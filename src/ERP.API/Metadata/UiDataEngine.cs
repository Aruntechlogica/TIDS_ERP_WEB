using System.Globalization;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Dapper;
using ERP.Application.Common.Interfaces;
using ERP.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace ERP.API.Metadata;

/// <summary>
/// The signed-in user's context from the JWT — what {"ctx":…} metadata refers to — plus the
/// params of the menu the screen was opened from ({"txnCode":"MRI"}) — what {"menu":…} refers to.
/// </summary>
public sealed record UiRequestCtx(string? UserId, string? CompCode, string? GroupId, string? ClientId,
    IReadOnlyDictionary<string, string?>? MenuParams = null)
{
    public object? Get(string name) => name switch
    {
        "compCode" => CompCode,
        "userId" => UserId,
        "groupId" => GroupId,
        "clientId" => ClientId,
        _ => null,
    };

    public string? Menu(string name) => MenuParams?.GetValueOrDefault(name);
}

/// <summary>HTTP status + body, so the controller stays a thin mapping.</summary>
public sealed record UiDataResult(int Status, object? Body)
{
    public static UiDataResult Ok(object? body) => new(200, body);
    public static UiDataResult NotFound(string msg) => new(404, msg);
    public static UiDataResult Bad(UiFieldError e) => new(400, new { field = e.Field, message = e.Message });
}

/// <summary>A document being saved — header and lines by field id, in database types. What hooks see and may change.</summary>
public sealed class UiDocument
{
    public required Dictionary<string, object?> Header { get; init; }
    public required Dictionary<string, List<Dictionary<string, object?>>> Lines { get; init; }
    /// <summary>The whole header as it stands in this save: stored values overlaid with what was sent and computed.</summary>
    public IReadOnlyDictionary<string, object?>? Current { get; init; }
}

/// <summary>
/// The generic data API behind every metadata screen: list/page, get, create, update, delete and
/// lookups, for any table a published definition names — no entity class, no controller per
/// screen. Masters are one row; documents are a header (MAIN source) plus LINE sources, read and
/// saved together in one transaction. Response shapes match /api/master (camelCase field ids,
/// Y/N as booleans, yyyy-MM-dd dates, {field, message} errors); a document's lines travel under
/// "_lines": { "&lt;sourceId&gt;": [ rows ] }.
///
/// Safety: every identifier in the SQL comes from a published definition that UiCompiler checked
/// against the data dictionary, re-checked by <see cref="IdentRx"/> when the plan is built; every
/// value is a bind parameter. Speed: the SQL for a screen is built once per published version; a
/// list page is one round trip (exact total via COUNT(*) OVER ()); a document save fetches all its
/// line keys in one query and inserts all its lines in one INSERT … SELECT, so a 50-line document costs
/// a handful of round trips, not 50+ (each is ~70 ms to the remote database).
/// </summary>
public sealed partial class UiDataEngine
{
    public const string LinesKey = "_lines";
    /// <summary>On a CHILD row: the stored row it was loaded from (its key, see <see cref="StoredRowId"/>). No key = a new row.</summary>
    public const string RowKeyKey = "_key";
    /// <summary>On a CHILD row that has a <see cref="RowKeyKey"/>: true when the user edited it. Untouched rows aren't written.</summary>
    public const string ChangedKey = "_changed";
    /// <summary>In a save body: per CHILD source, the keys of the stored rows the user removed.</summary>
    public const string RemovedKey = "_removed";

    private readonly ERPDbContext _db;
    private readonly ISqlQuery _sql;
    private readonly IMemoryCache _cache;
    private readonly IReadOnlyDictionary<string, IScreenHook> _hooks;

    // Tables up to this size get an exact total with their page; bigger ones use hasMore.
    private const long CountTotalUpTo = 50_000;
    // Cached lookups (STATIC / COMPANY) are loaded whole; searched ones (NONE) use LKP_MAX_ROWS.
    private const int CachedLookupRows = 5_000;
    private static readonly TimeSpan LookupTtl = TimeSpan.FromMinutes(5);
    // Rows per INSERT statement — well inside Oracle's bind limit even for wide line tables.
    private const int InsertChunk = 200;

    private static readonly ConditionalWeakTable<UiScreenDef, ScreenPlan> Plans = new();

    public UiDataEngine(ERPDbContext db, ISqlQuery sql, IMemoryCache cache, IEnumerable<IScreenHook> hooks)
    {
        _db = db;
        _sql = sql;
        _cache = cache;
        _hooks = hooks.ToDictionary(h => h.Name, StringComparer.Ordinal);
    }

    [GeneratedRegex("^[A-Z][A-Z0-9_$#]{0,127}$")]
    private static partial Regex IdentRx();

    // ── Read ────────────────────────────────────────────────────────────────

    /// <summary>A list's date filter: one main field holding a date, an inclusive day range (yyyy-MM-dd).</summary>
    public sealed record DateRange(string Field, string From, string To);

    public async Task<UiDataResult> PageAsync(UiScreenDef def, UiRequestCtx ctx, string? search, int offset, int limit, CancellationToken ct,
        DateRange? date = null)
    {
        var plan = Plan(def).Main;
        if (MissingMenu(plan, ctx) is { } needs) return UiDataResult.Bad(needs);
        offset = Math.Max(0, offset);
        limit = limit is <= 0 or > 500 ? def.PageSize : limit;

        var (where, p) = BaseWhere(plan.Source, ctx);
        if (date is not null)
        {
            // The field must be a date column of this screen's own table — the client names it, metadata decides.
            if (!plan.ById.TryGetValue(date.Field, out var df) || df.Column is null
                || !plan.Source.Columns.TryGetValue(df.Column, out var dc) || dc.Kind != "date")
                return UiDataResult.Bad(new UiFieldError(null, $"'{date.Field}' is not a date field of {def.Title.En}."));
            if (!DateTime.TryParseExact(date.From, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var from)
                || !DateTime.TryParseExact(date.To, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var to))
                return UiDataResult.Bad(new UiFieldError(null, "A date range is two yyyy-MM-dd dates."));
            // Inclusive of the whole last day, and still index-friendly (no TRUNC on the column).
            where.Add($"{df.Column} >= :ui_dfrom AND {df.Column} < :ui_dto");
            p.Add("ui_dfrom", from);
            p.Add("ui_dto", to.AddDays(1));
        }
        var term = (search ?? "").Trim();
        if (term.Length > 0 && plan.SearchCols.Count > 0)
        {
            where.Add("(" + string.Join(" OR ", plan.SearchCols.Select(c => $"UPPER({c}) LIKE :q")) + ")");
            p.Add("q", "%" + term.ToUpperInvariant() + "%");
        }
        var count = plan.CountTotal ? ", COUNT(*) OVER () AS UI_TOTAL_ROWS" : "";
        var sql = $"SELECT {plan.ListCols}{count} FROM {plan.Table}{Where(where)} ORDER BY {plan.OrderBy} OFFSET :off ROWS FETCH NEXT :lim ROWS ONLY";
        p.Add("off", offset);
        p.Add("lim", plan.CountTotal ? limit : limit + 1);   // one extra row answers "is there more?"

        var raw = await QueryRows(sql, p, ct);
        int? total = plan.CountTotal ? (raw.Count > 0 ? Convert.ToInt32(raw[0]["UI_TOTAL_ROWS"]) : offset == 0 ? 0 : null) : null;
        var hasMore = plan.CountTotal ? total is { } t && offset + raw.Count < t : raw.Count > limit;
        var rows = raw.Take(limit).Select(r => ToClientRow(plan, plan.ListFields, r)).ToList();
        foreach (var row in rows)
            foreach (var f in plan.ListCalcs)
            {
                try { row[f.Id] = UiLogic.Eval(f.Calc!.Value, n => n.StartsWith("$ctx.", StringComparison.Ordinal) ? ctx.Get(n[5..]) : row.GetValueOrDefault(n)); }
                catch (Exception ex) when (ex is not OperationCanceledException) { row[f.Id] = null; }
            }
        return UiDataResult.Ok(new { rows, total, hasMore });
    }

    public async Task<UiDataResult> GetAsync(UiScreenDef def, UiRequestCtx ctx, string id, CancellationToken ct)
    {
        var screen = Plan(def);
        var plan = screen.Main;
        if (!TryKeys(plan, id, out var keys)) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");
        var stored = await LoadRawAsync(plan, ctx, keys, ct);
        if (stored is null) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");

        var row = ToClientRow(plan, plan.Fields, stored);
        if (screen.Lines.Count > 0)
        {
            var lines = new Dictionary<string, object?>(StringComparer.Ordinal);
            foreach (var lp in screen.Lines)
            {
                var (where, p) = LinkWhere(lp, stored);
                var rows = await QueryRows($"SELECT {lp.SelectCols} FROM {lp.Table}{Where(where)} ORDER BY {lp.OrderBy}", p, ct);
                lines[lp.Source.Id] = rows.Select(r =>
                {
                    var line = ToClientRow(lp, lp.Fields, r);
                    if (lp.Source.Role == "CHILD") line[RowKeyKey] = StoredRowId(lp, r);
                    return line;
                }).ToList();
            }
            row[LinesKey] = lines;
        }
        var lctx = new UiHookContext(def, _sql, ctx.UserId, ctx.CompCode, IsNew: false);
        if (Hook(def) is { } hook) await hook.OnLoadAsync(lctx, row);
        if (def.Behaviours.Count > 0) await UiBehaviours.OnLoadAsync(lctx, row);
        return UiDataResult.Ok(row);
    }

    // ── Write ───────────────────────────────────────────────────────────────

    public Task<UiDataResult> CreateAsync(UiScreenDef def, UiRequestCtx ctx, Dictionary<string, JsonElement> body, bool dryRun, CancellationToken ct) =>
        SaveAsync(def, ctx, null, body, dryRun, ct);

    public Task<UiDataResult> UpdateAsync(UiScreenDef def, UiRequestCtx ctx, string id, Dictionary<string, JsonElement> body, bool dryRun, CancellationToken ct) =>
        SaveAsync(def, ctx, id, body, dryRun, ct);

    /// <summary>
    /// Create (id null) or update one row — and, for a document, replace the lines of every line
    /// source the body carries (a source left out of "_lines" keeps its lines). Order inside the
    /// transaction: line formulas → hook (authoritative values, e.g. from DB procedures) → header
    /// formulas (totals over the lines) → document number + keys → header → lines → after-save hook.
    /// <paramref name="dryRun"/> does all of it, triggers included, then rolls back.
    /// </summary>
    private async Task<UiDataResult> SaveAsync(UiScreenDef def, UiRequestCtx ctx, string? id, Dictionary<string, JsonElement> body, bool dryRun, CancellationToken ct)
    {
        var screen = Plan(def);
        var main = screen.Main;
        var isNew = id is null;
        if (main.Source.ReadOnly) return new UiDataResult(405, $"{def.Title.En} is read-only.");
        if (MissingMenu(main, ctx) is { } needs) return UiDataResult.Bad(needs);
        var keys = new List<object?>();
        if (!isNew && !TryKeys(main, id!, out keys)) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");

        var hook = Hook(def);
        var hctx = new UiHookContext(def, _sql, ctx.UserId, ctx.CompCode, isNew) { Body = body };
        if (hook is not null && await hook.ValidateAsync(hctx, body) is { } hookErr) return UiDataResult.Bad(hookErr);

        // What the row looks like now: for the lock rule, and for header values the lines copy.
        Dictionary<string, object?>? stored = null;
        if (!isNew && (main.Source.LockRule is not null || screen.Lines.Count > 0))
        {
            var raw = await LoadRawAsync(main, ctx, keys, ct);
            if (raw is null) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");
            stored = main.Fields.ToDictionary(f => f.Id, f => raw.TryGetValue(f.Column!, out var v) ? v is DBNull ? null : v : null, StringComparer.Ordinal);
            if (main.Source.LockRule is { } lr && UiLogic.Truthy(UiLogic.Eval(lr, Vars(main, stored, ctx))))
                return UiDataResult.Bad(new UiFieldError(null, main.Source.LockMessage?.En ?? $"This {def.Title.En} is locked and can no longer be changed."));
        }

        var (header, err) = ReadValues(main, body, ctx, isNew, null, null);
        if (err is not null) return UiDataResult.Bad(err);
        if (!isNew) for (var k = 0; k < main.KeyFields.Count; k++) header[main.KeyFields[k].Id] = keys[k];
        // The company always comes from the signed-in context (lines copy it from here).
        if (main.Source.CompanyColumn is { } compCol && main.ByColumn.TryGetValue(compCol, out var compField)) header[compField.Id] = ctx.CompCode;
        var full = new Dictionary<string, object?>(stored ?? [], StringComparer.Ordinal);   // stored, overlaid with what was sent
        foreach (var (k, v) in header) full[k] = v;

        // Lines: every LINE source the body carries is replaced as a set. A CHILD source is saved row by
        // row (SaveChildRowsAsync): each row says which stored row it is (_key, none = new) and whether the
        // user changed it (_changed); _removed lists the stored rows the user deleted.
        var lines = new Dictionary<string, List<Dictionary<string, object?>>>(StringComparer.Ordinal);
        var rowKeys = new Dictionary<string, List<List<object?>?>>(StringComparer.Ordinal);   // CHILD: each row's stored key
        var untouched = new Dictionary<string, HashSet<int>>(StringComparer.Ordinal);         // CHILD: rows not to write
        var removed = new Dictionary<string, List<List<object?>>>(StringComparer.Ordinal);    // CHILD: stored rows to delete
        var sent = body.TryGetValue(LinesKey, out var lj) && lj.ValueKind == JsonValueKind.Object ? lj : (JsonElement?)null;
        var sentRemoved = body.TryGetValue(RemovedKey, out var rj) && rj.ValueKind == JsonValueKind.Object ? rj : (JsonElement?)null;
        foreach (var lp in screen.Lines)
        {
            var child = lp.Source.Role == "CHILD";
            if (child && sentRemoved is { } allRemoved && allRemoved.TryGetProperty(lp.Source.Id, out var gone) && gone.ValueKind == JsonValueKind.Array)
            {
                var keysGone = new List<List<object?>>();
                foreach (var k in gone.EnumerateArray())
                {
                    if (isNew || k.ValueKind != JsonValueKind.String || !TryKeys(lp, k.GetString()!, out var kg))
                        return UiDataResult.Bad(new UiFieldError(null, $"'{k}' is not a stored row of this {def.Title.En} — reload it and try again."));
                    keysGone.Add(kg);
                }
                removed[lp.Source.Id] = keysGone;
            }
            if (sent is not { } all || !all.TryGetProperty(lp.Source.Id, out var arr) || arr.ValueKind != JsonValueKind.Array)
            {
                if (isNew && (lp.Source.MinRows ?? 0) > 0) return UiDataResult.Bad(new UiFieldError(null, MinRowsMessage(lp)));
                // Removals alone still need the source in the write below.
                if (removed.ContainsKey(lp.Source.Id)) { lines[lp.Source.Id] = []; rowKeys[lp.Source.Id] = []; }
                continue;
            }
            var rows = new List<Dictionary<string, object?>>();
            var keysOf = new List<List<object?>?>();
            var i = 0;
            foreach (var el in arr.EnumerateArray())
            {
                if (el.ValueKind != JsonValueKind.Object) return UiDataResult.Bad(new UiFieldError(null, $"Line {i + 1} is not a row."));
                var rowBody = el.EnumerateObject().ToDictionary(p => p.Name, p => p.Value, StringComparer.Ordinal);
                List<object?>? rowKey = null;
                if (child && rowBody.TryGetValue(RowKeyKey, out var kj) && kj.ValueKind == JsonValueKind.String)
                {
                    if (isNew || !TryKeys(lp, kj.GetString()!, out var parsed))
                        return UiDataResult.Bad(LineError(lp, i, new UiFieldError(null, $"this row is not a stored row of this {def.Title.En} — reload it and try again.")));
                    rowKey = parsed;
                    if (!(rowBody.TryGetValue(ChangedKey, out var cj) && cj.ValueKind == JsonValueKind.True))
                    {
                        if (!untouched.TryGetValue(lp.Source.Id, out var set)) untouched[lp.Source.Id] = set = [];
                        set.Add(i);
                    }
                }
                var (rv, rerr) = ReadValues(lp, rowBody, ctx, isNew: rowKey is null, main, full);
                if (rerr is not null) return UiDataResult.Bad(LineError(lp, i, rerr));
                if (child) FillLinks(lp, rv, full);
                rows.Add(rv);
                keysOf.Add(rowKey);
                i++;
            }
            if (rows.Count < (lp.Source.MinRows ?? 0)) return UiDataResult.Bad(new UiFieldError(null, MinRowsMessage(lp)));
            lines[lp.Source.Id] = rows;
            if (child) rowKeys[lp.Source.Id] = keysOf;
        }

        if (Validate(main, header, Vars(main, header, ctx), isNew) is { } valErr) return UiDataResult.Bad(valErr);
        foreach (var lp in screen.Lines.Where(l => lines.ContainsKey(l.Source.Id)))
        {
            var skip = untouched.GetValueOrDefault(lp.Source.Id);
            var keyed = rowKeys.GetValueOrDefault(lp.Source.Id);
            for (var i = 0; i < lines[lp.Source.Id].Count; i++)
            {
                // A CHILD row the user didn't touch isn't written, so legacy values in it never block a save.
                if (skip?.Contains(i) == true) continue;
                if (Validate(lp, lines[lp.Source.Id][i], Vars(lp, lines[lp.Source.Id][i], ctx, main, full), isNew: keyed?[i] is null) is { } le)
                    return UiDataResult.Bad(LineError(lp, i, le));
            }
        }
        // Every lookup value must be a legal pick under this save's parent values (UiLookupCheck.cs).
        if (await CheckLookupsAsync(def, screen, ctx, isNew, keys, header, stored, full, lines, untouched, ct) is { } lookupErr)
            return UiDataResult.Bad(lookupErr);

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            foreach (var lp in screen.Lines.Where(l => lines.ContainsKey(l.Source.Id)))
                foreach (var row in lines[lp.Source.Id])
                    ApplyCalcs(lp, row, Vars(lp, row, ctx, main, full));

            if (hook is not null && await hook.BeforeSaveAsync(hctx, new UiDocument { Header = header, Lines = lines }) is { } beforeErr)
                return UiDataResult.Bad(beforeErr);
            if (def.Behaviours.Count > 0 && await UiBehaviours.BeforeSaveAsync(hctx, new UiDocument { Header = header, Lines = lines }) is { } behaviourErr)
                return UiDataResult.Bad(behaviourErr);

            // Header formulas — but a total over lines that weren't sent stays as stored.
            var skip = false;
            var headerVars = Vars(main, header, ctx, null, null, lines, onMissingLines: () => skip = true);
            foreach (var f in main.Fields.Where(f => f.Calc is not null))
            {
                skip = false;
                var v = Calc(f, main, headerVars);
                if (!skip) header[f.Id] = v;
            }

            if (isNew)
            {
                foreach (var f in main.Fields.Where(f => f.Default is { } d && IsDocNo(d) && header.GetValueOrDefault(f.Id) is null or ""))
                {
                    var spec = f.Default!.Value.EnumerateObject().First();
                    var txnField = main.ById[spec.Value.GetString()!];
                    var txn = header.GetValueOrDefault(txnField.Id) as string;
                    if (string.IsNullOrEmpty(txn)) return UiDataResult.Bad(new UiFieldError(f.Id, $"{Label(f)} needs a transaction code."));
                    try { header[f.Id] = (decimal)await _sql.GenDocNoAsync(ctx.CompCode ?? "", txn, ct); }
                    catch (Exception ex) when (spec.Name == "docNoOrMax" && ex.GetBaseException().Message.Contains("ORA-20486"))
                    {
                        // No OM_TXN_DOC_RANGE row for this company + txn (ORA-20486): number after the highest
                        // one used, as SalesOrderController did for the legacy SO codes.
                        var (nw, np) = (new List<string> { $"{txnField.Column} = :txn" }, new DynamicParameters(new { txn }));
                        if (main.Source.CompanyColumn is { } cc) { nw.Add($"{cc} = :comp"); np.Add("comp", ctx.CompCode); }
                        header[f.Id] = await _sql.ExecuteScalarAsync<decimal>($"SELECT NVL(MAX({f.Column}), 0) + 1 FROM {main.Table}{Where(nw)}", np, ct);
                    }
                }

                if (main.Source.KeyGen != "NONE")
                    header[main.KeyFields[0].Id] = (await NextKeysAsync(main, 1, ct))[0];
                else
                {
                    var (kw, kp) = (new List<string>(), new DynamicParameters());
                    AddKeyWhere(main, main.KeyFields.Select(f => header[f.Id]).ToList(), kw, kp);
                    if (await _sql.ExecuteScalarAsync<decimal>($"SELECT COUNT(*) FROM {main.Table}{Where(kw)}", kp, ct) > 0)
                        return new UiDataResult(409, $"A record with key '{RowId(main, header)}' already exists.");
                }
                await InsertRowsAsync(main, [header], [], ctx, ct);
            }
            else
            {
                var sets = new List<string>();
                var p = new DynamicParameters();
                var i = 0;
                foreach (var f in main.Fields)
                {
                    // Only what the client sent (or a formula set), and only what may change after create.
                    if (!header.ContainsKey(f.Id) || main.KeyFields.Contains(f) || f.ReadOnly == "NEW_ONLY"
                        || (f.ReadOnly == "Y" && f.Calc is null) || f.Column == main.Source.CompanyColumn) continue;
                    sets.Add($"{f.Column} = :v{i}"); p.Add($"v{i++}", header[f.Id]);
                }
                if (main.Source.Audit.UpdatedBy is { } ub) { sets.Add($"{ub} = :p_uid"); p.Add("p_uid", Uid(ctx)); }
                if (main.Source.Audit.UpdatedAt is { } ua) sets.Add($"{ua} = SYSDATE");
                if (sets.Count > 0)
                {
                    var (where, wp) = BaseWhere(main.Source, ctx);
                    p.AddDynamicParams(wp);
                    AddKeyWhere(main, keys, where, p);
                    if (await _sql.ExecuteAsync($"UPDATE {main.Table} SET {string.Join(", ", sets)}{Where(where)}", p, ct) == 0)
                        return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");
                }
            }

            if (hook is not null && lines.Count > 0)
            {
                var current = new Dictionary<string, object?>(full, StringComparer.Ordinal);
                foreach (var (k, v) in header) current[k] = v;
                if (await hook.BeforeLinesAsync(hctx, new UiDocument { Header = header, Lines = lines, Current = current }) is { } linesErr)
                    return UiDataResult.Bad(linesErr);
            }

            // Lines: drop the old set, insert the new one (as the hand-built document screens do).
            var parentRaw = main.Fields.ToDictionary(f => f.Column!, f => (stored ?? new()).GetValueOrDefault(f.Id), StringComparer.Ordinal);
            foreach (var (fid, v) in header) if (main.ById.TryGetValue(fid, out var hf)) parentRaw[hf.Column!] = v;
            foreach (var lp in screen.Lines.Where(l => lines.ContainsKey(l.Source.Id)))
            {
                var linkValues = lp.Links.Select(l => (l.Column, parentRaw.GetValueOrDefault(l.ParentField.Column!))).ToList();
                if (lp.Source.Role == "CHILD")
                {
                    if (isNew) foreach (var row in lines[lp.Source.Id]) FillLinks(lp, row, header);   // a generated parent key is known only now
                    if (await SaveChildRowsAsync(lp, lines[lp.Source.Id], rowKeys[lp.Source.Id], untouched.GetValueOrDefault(lp.Source.Id),
                            removed.GetValueOrDefault(lp.Source.Id) ?? [], parentRaw, linkValues, isNew, ctx, ct) is { } childErr)
                        return UiDataResult.Bad(childErr);
                    continue;
                }
                if (!isNew)
                {
                    var (where, p) = LinkWhere(lp, parentRaw);
                    await _sql.ExecuteAsync($"DELETE FROM {lp.Table}{Where(where)}", p, ct);
                }
                var rows = lines[lp.Source.Id];
                if (rows.Count == 0) continue;
                if (lp.Source.KeyGen != "NONE")
                {
                    var newKeys = await NextKeysAsync(lp, rows.Count, ct);
                    for (var r = 0; r < rows.Count; r++) rows[r][lp.KeyFields[0].Id] = newKeys[r];
                }
                await InsertRowsAsync(lp, rows, linkValues, ctx, ct);
            }

            var saved = ToClientValues(main, header);
            if (lines.Count > 0)
                saved[LinesKey] = lines.ToDictionary(kv => kv.Key,
                    kv => (object?)kv.Value.Select(r => ToClientValues(screen.Lines.First(l => l.Source.Id == kv.Key), r)).ToList());
            if (hook is not null && await hook.AfterSaveAsync(hctx, saved) is { } afterErr) return UiDataResult.Bad(afterErr);

            if (dryRun) saved["_dryRun"] = true;   // everything ran — triggers included — and now rolls back
            else
            {
                await tx.CommitAsync(ct);
                // Lookup lists over these tables are reloaded on this node (UiDataGenerations).
                UiDataGenerations.Bump(main.Table);
                foreach (var lp in screen.Lines.Where(l => lines.ContainsKey(l.Source.Id))) UiDataGenerations.Bump(lp.Table);
            }
            return UiDataResult.Ok(saved);
        }
        catch (Exception ex) when (OracleError(screen, ex) is { } oraErr) { return UiDataResult.Bad(oraErr); }
    }

    /// <summary>
    /// Saves a CHILD source row by row — a master's own records, like a customer's payment terms.
    /// Only what the user did is written: stored rows they removed are deleted, rows they edited are
    /// updated (only the columns the screen shows), new rows are inserted. Rows nobody touched stay as
    /// they are — including rows another user or the desktop app added meanwhile, and columns the screen
    /// doesn't carry (credit used, system ids) — and their triggers don't fire again. Deletes run first,
    /// so a row removed and added back with the same key saves. On a new record, a row the database's own
    /// triggers already made isn't inserted twice (a new customer with a salesman gets a default
    /// payment term from TRG_DEVICE_CUST_UPD, and the user can't see that row yet).
    /// </summary>
    private async Task<UiFieldError?> SaveChildRowsAsync(SrcPlan lp, List<Dictionary<string, object?>> rows, List<List<object?>?> rowKeys,
        HashSet<int>? untouched, List<List<object?>> removed, Dictionary<string, object?> parentRaw,
        IReadOnlyList<(string Column, object? Value)> linkValues, bool isNew, UiRequestCtx ctx, CancellationToken ct)
    {
        foreach (var key in removed)
        {
            var (where, p) = LinkWhere(lp, parentRaw);   // the parent's link too: a key can only reach this record's rows
            AddKeyWhere(lp, key, where, p);
            await _sql.ExecuteAsync($"DELETE FROM {lp.Table}{Where(where)}", p, ct);   // already gone is what the user wanted
        }

        var linkCols = lp.Links.Select(l => l.Column).ToHashSet(StringComparer.Ordinal);
        var inserts = new List<Dictionary<string, object?>>();
        for (var i = 0; i < rows.Count; i++)
        {
            if (rowKeys[i] is not { } key) { inserts.Add(rows[i]); continue; }
            if (untouched?.Contains(i) == true) continue;
            var (where, p) = LinkWhere(lp, parentRaw);
            var sets = new List<string>();
            var n = 0;
            foreach (var f in lp.Fields)
            {
                if (!rows[i].TryGetValue(f.Id, out var v) || linkCols.Contains(f.Column!) || f.Column == lp.Source.CompanyColumn
                    || f.ReadOnly == "NEW_ONLY" || (f.ReadOnly == "Y" && f.Calc is null)) continue;
                sets.Add($"{f.Column} = :v{n}");
                p.Add($"v{n++}", v);
            }
            if (sets.Count == 0) continue;
            if (lp.Source.Audit.UpdatedBy is { } ub) { sets.Add($"{ub} = :p_uid"); p.Add("p_uid", Uid(ctx)); }
            if (lp.Source.Audit.UpdatedAt is { } ua) sets.Add($"{ua} = SYSDATE");
            AddKeyWhere(lp, key, where, p);
            if (await _sql.ExecuteAsync($"UPDATE {lp.Table} SET {string.Join(", ", sets)}{Where(where)}", p, ct) == 0)
                return LineError(lp, i, new UiFieldError(null, "this row was removed meanwhile — reload the record and try again."));
        }

        if (inserts.Count > 0 && isNew)
        {
            var (where, p) = LinkWhere(lp, parentRaw);
            var made = (await QueryRows($"SELECT {lp.SelectCols} FROM {lp.Table}{Where(where)}", p, ct))
                .Select(r => StoredRowId(lp, r)).ToHashSet(StringComparer.Ordinal);
            inserts.RemoveAll(r => made.Contains(RowId(lp, r)));
        }

        if (inserts.Count == 0) return null;
        if (lp.Source.KeyGen != "NONE")
        {
            var newKeys = await NextKeysAsync(lp, inserts.Count, ct);
            for (var r = 0; r < inserts.Count; r++) inserts[r][lp.KeyFields[0].Id] = newKeys[r];
        }
        await InsertRowsAsync(lp, inserts, linkValues, ctx, ct);
        return null;
    }

    /// <summary>
    /// Runs a FORM / ROW action of type PROC on one stored row: the procedure the definition names
    /// (checked against USER_PROCEDURES at publish), with its ACT_PARAMS bound by name from the row's
    /// fields, the context or constants — e.g. Confirm → PROC_TIDS_OPR_CONFIRM(TRAN_CODE, SYS_ID). The
    /// action's enable rule is checked again here against the stored row. Procedures like the confirm
    /// routines manage their own commit, so no transaction is opened around them.
    /// </summary>
    public async Task<UiDataResult> RunActionAsync(UiScreenDef def, UiRequestCtx ctx, string id, string actionId, CancellationToken ct)
    {
        var action = def.Actions.FirstOrDefault(a => a.Id == actionId && !a.Hidden && a.Place is "FORM" or "ROW");
        if (action is null || action.Type != "PROC") return UiDataResult.NotFound($"'{actionId}' is not an action of {def.Title.En} that runs on the server.");
        var screen = Plan(def);
        var main = screen.Main;
        if (!TryKeys(main, id, out var keys)) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");
        var raw = await LoadRawAsync(main, ctx, keys, ct);
        if (raw is null) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");
        var stored = main.Fields.ToDictionary(f => f.Id, f => raw.TryGetValue(f.Column!, out var v) && v is not DBNull ? v : null, StringComparer.Ordinal);
        if (action.EnableRule is { } rule && !UiLogic.Truthy(UiLogic.Eval(rule, Vars(main, stored, ctx))))
            return UiDataResult.Bad(new UiFieldError(null, $"{action.Label?.En ?? action.Id} is not available for this record."));

        var args = new List<string>();
        var p = new DynamicParameters();
        var i = 0;
        foreach (var prm in action.Params is { ValueKind: JsonValueKind.Object } ap ? ap.EnumerateObject() : default)
        {
            if (prm.Name == UiCompiler.LabelRuleKey) continue;   // the button's label rule, not an argument
            var spec = prm.Value.EnumerateObject().First();
            object? value = spec.Name switch
            {
                "field" => stored.GetValueOrDefault(spec.Value.GetString()!),
                "ctx" => ctx.Get(spec.Value.GetString()!),
                "menu" => ctx.Menu(spec.Value.GetString()!),
                "today" => DateTime.Today,
                "now" => DateTime.Now,
                _ => spec.Value.ValueKind switch
                {
                    JsonValueKind.Number => spec.Value.GetDecimal(),
                    JsonValueKind.String => spec.Value.GetString(),
                    JsonValueKind.True => "Y",
                    JsonValueKind.False => "N",
                    _ => null,
                },
            };
            args.Add($"{Ident(prm.Name)} => :a{i}");
            p.Add($"a{i++}", value);
        }
        try
        {
            await _sql.ExecuteAsync($"BEGIN {action.Target}({string.Join(", ", args)}); END;", p, ct);
            UiDataGenerations.Bump(main.Table);
        }
        catch (Exception ex) when (OracleError(screen, ex) is { } err) { return UiDataResult.Bad(err); }
        return await GetAsync(def, ctx, id, ct);
    }

    /// <summary>
    /// A field action (<see cref="UiFieldActions"/>): "+ Attach …" under a dropdown. Its arguments are read from the
    /// form as posted (body: field id → value) by the action's "args"; it runs and commits on its own, then every
    /// list of the screen is reloaded on this node, and the field takes the "pick" input's value.
    /// </summary>
    public async Task<UiDataResult> FieldActionAsync(UiScreenDef def, UiRequestCtx ctx, string actionId, Dictionary<string, JsonElement> body,
        CancellationToken ct)
    {
        var action = def.Actions.FirstOrDefault(a => a.Id == actionId && !a.Hidden && a.Place == "FIELD" && a.Type == "HOOK");
        if (action is null || !UiFieldActions.All.TryGetValue(action.Target, out var handler) || action.Params is not { ValueKind: JsonValueKind.Object } prm)
            return UiDataResult.NotFound($"'{actionId}' is not a field action of {def.Title.En}.");
        object? Field(string id) => body.TryGetValue(id, out var v) ? UiFieldActions.Value(v) : null;
        if (action.EnableRule is { } rule && !UiLogic.Truthy(UiLogic.Eval(rule, n => n.StartsWith("$ctx.", StringComparison.Ordinal) ? ctx.Get(n[5..]) : Field(n))))
            return UiDataResult.Bad(new UiFieldError(null, $"{action.Label?.En ?? action.Id} is not available yet."));

        var args = new Dictionary<string, object?>(StringComparer.Ordinal);
        foreach (var a in prm.TryGetProperty("args", out var aj) && aj.ValueKind == JsonValueKind.Object ? aj.EnumerateObject() : default)
        {
            var spec = a.Value.EnumerateObject().First();
            args[a.Name] = spec.Name switch
            {
                "field" => Field(spec.Value.GetString()!),
                "ctx" => ctx.Get(spec.Value.GetString()!),
                "menu" => ctx.Menu(spec.Value.GetString()!),
                _ => UiFieldActions.Value(spec.Value),
            };
            if (args[a.Name] is null && handler.Required.Contains(a.Name))
            {
                var fid = spec.Name == "field" ? spec.Value.GetString() : null;
                var label = fid is null ? a.Name : def.Fields.FirstOrDefault(f => f.Source == "main" && f.Id == fid)?.Label.En ?? fid;
                return UiDataResult.Bad(new UiFieldError(fid, $"{label} is required."));
            }
        }

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            if (await handler.Execute(_sql, ctx, args, ct) is { } error)
            {
                await tx.RollbackAsync(CancellationToken.None);
                return UiDataResult.Bad(new UiFieldError(null, error));
            }
            await tx.CommitAsync(ct);
        }
        catch (Exception ex) when (OracleError(Plan(def), ex) is { } err) { await tx.RollbackAsync(CancellationToken.None); return UiDataResult.Bad(err); }
        foreach (var l in def.Lookups) UiDataGenerations.Bump(l.Source);
        return UiDataResult.Ok(new { value = Str(prm, "pick") is { } pick ? Field(pick) : null });
    }

    /// <summary>The screen's BUILTIN "delete" action, if it declares one: its enable rule says which records can be deleted.</summary>
    internal static UiActionDef? DeleteAction(UiScreenDef def) => def.Actions.FirstOrDefault(a => a.Type == "BUILTIN" && a.Target == "delete");

    private static string? Str(JsonElement e, string name) =>
        e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    /// <summary>Physical delete, like MasterController; a document's lines go first. Locked rows and referenced rows are refused.</summary>
    public async Task<UiDataResult> DeleteAsync(UiScreenDef def, UiRequestCtx ctx, string id, CancellationToken ct)
    {
        var screen = Plan(def);
        var main = screen.Main;
        if (main.Source.ReadOnly) return new UiDataResult(405, $"{def.Title.En} is read-only.");
        if (!TryKeys(main, id, out var keys)) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");
        var raw = await LoadRawAsync(main, ctx, keys, ct);
        if (raw is null) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");
        var stored = main.Fields.ToDictionary(f => f.Id, f => raw.TryGetValue(f.Column!, out var v) && v is not DBNull ? v : null, StringComparer.Ordinal);
        if (main.Source.LockRule is { } lr && UiLogic.Truthy(UiLogic.Eval(lr, Vars(main, stored, ctx))))
            return UiDataResult.Bad(new UiFieldError(null, main.Source.LockMessage?.En ?? $"This {def.Title.En} is locked and can't be deleted."));
        // A BUILTIN "delete" action governs deleting: hidden, or its enable rule false for this record, means no delete
        // (an invoice or an order, which their old pages never deleted).
        if (DeleteAction(def) is { } del && (del.Hidden || del.EnableRule is { } er && !UiLogic.Truthy(UiLogic.Eval(er, Vars(main, stored, ctx)))))
            return new UiDataResult(405, $"{def.Title.En} records can't be deleted here.");

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            foreach (var lp in screen.Lines)
            {
                var (lw, lpar) = LinkWhere(lp, raw);
                await _sql.ExecuteAsync($"DELETE FROM {lp.Table}{Where(lw)}", lpar, ct);
            }
            var (where, p) = BaseWhere(main.Source, ctx);
            AddKeyWhere(main, keys, where, p);
            var n = await _sql.ExecuteAsync($"DELETE FROM {main.Table}{Where(where)}", p, ct);
            if (n == 0) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");
            await tx.CommitAsync(ct);
            UiDataGenerations.Bump(main.Table);
            foreach (var lp in screen.Lines) UiDataGenerations.Bump(lp.Table);
            return new UiDataResult(204, null);
        }
        catch (Exception ex) when (OracleError(screen, ex) is { } err) { return UiDataResult.Bad(err); }
    }

    // ── Lookups ─────────────────────────────────────────────────────────────

    /// <param name="args">Query-string values; the lookup's params are read from here by name, and "value" asks for one exact option
    /// (the label of a value already on a record — edit mode — whether or not it is on the first page of a searched list).</param>
    /// <param name="pull">Rows of the field's line pull (FLD_PULL) instead of its own options; the pull's param comes from <paramref name="args"/>.</param>
    public async Task<UiDataResult> LookupAsync(UiScreenDef def, UiRequestCtx ctx, string source, string fieldId,
        string? q, IReadOnlyDictionary<string, string?> args, CancellationToken ct, bool pull = false)
    {
        var field = def.Fields.FirstOrDefault(f => f.Source == source && f.Id == fieldId);
        var lookupId = pull ? field?.Pull?.Lookup : field?.Lookup;
        var lkp = lookupId is null ? null : def.Lookups.FirstOrDefault(l => l.Id == lookupId);
        if (lkp is null) return UiDataResult.NotFound(pull ? $"'{fieldId}' has no pull." : $"'{fieldId}' has no lookup.");

        var (where, p, varying) = LookupWhere(lkp, ctx, name => args.GetValueOrDefault(name), "f");
        var exact = args.GetValueOrDefault("value") is { Length: > 0 } ev ? ev.Trim() : null;

        // A cached list is one per definition, company (COMPANY) and filter value, so Customers-by-Division
        // or the divisions of one txn code are each loaded once and then served from memory.
        var cached = lkp.Cache != "NONE";
        var key = cached ? UiLookupRules.CacheKey(lkp, ctx.CompCode, varying, UiDataGenerations.Of(lkp.Source)) : default;
        if (cached && _cache.TryGetValue(key, out List<UiOption>? hit))
            return UiDataResult.Ok(exact is null ? hit : hit!.Where(o => o.Value == exact).ToList());

        var (v, l) = (Ident(lkp.ValueColumn), Ident(lkp.LabelColumn));
        var term = cached || exact is not null ? "" : (q ?? "").Trim();   // cached lists are loaded whole and filtered in the browser
        if (exact is not null) { where.Add($"{v} = :value"); p.Add("value", exact); }
        else if (!cached && term.Length < lkp.MinChars) return UiDataResult.Ok(Array.Empty<UiOption>());   // a big list waits for typing
        var arLabel = lkp.LabelArColumn is { } ar ? Ident(ar) : null;
        if (term.Length > 0)
        {
            where.Add($"(UPPER({v}) LIKE :q OR UPPER({l}) LIKE :q{(arLabel is null ? "" : $" OR {arLabel} LIKE :qa")})");
            p.Add("q", "%" + term.ToUpperInvariant() + "%");
            if (arLabel is not null) p.Add("qa", "%" + term + "%");
        }
        var extras = lkp.ExtraColumns.Select(Ident).ToList();
        var select = string.Join(", ", new[] { v, l }.Concat(arLabel is null ? [] : [arLabel]).Concat(extras).Distinct());
        p.Add("lim", exact is not null ? 1 : cached ? CachedLookupRows : lkp.MaxRows);
        var sql = $"SELECT {select} FROM {Ident(lkp.Source)}{Where(where)} ORDER BY {Ident(lkp.OrderColumn ?? lkp.LabelColumn)} FETCH FIRST :lim ROWS ONLY";

        List<IDictionary<string, object?>> rows;
        try { rows = await QueryRows(sql, p, ct); }
        catch (Exception ex) when (ex.GetType().FullName == "Oracle.ManagedDataAccess.Client.OracleException")
        {
            // e.g. ORA-01722: a param that isn't a number for a NUMBER column — the caller's mistake, not a crash.
            return UiDataResult.Bad(new UiFieldError(fieldId, $"The list for {Label(field!)} could not be read with those values."));
        }
        var options = rows.Select(r => new UiOption(
            Text(r[lkp.ValueColumn]), Text(r[lkp.LabelColumn]),
            extras.Count == 0 ? null : extras.Select(e => Text(r[e])).ToList(),
            arLabel is null ? null : Text(r[arLabel]) is { Length: > 0 } a ? a : null)).ToList();
        // Empty lists aren't kept: a parent value nobody has rows for costs a query, never memory.
        if (cached && exact is null && options.Count > 0) _cache.Set(key, options, LookupTtl);
        return UiDataResult.Ok(options);
    }

    /// <summary>
    /// A lookup's WHERE: its filter (constants, ctx, the menu's params, and params read through
    /// <paramref name="param"/>) and its company column; every value bound, bind names prefixed with
    /// <paramref name="prefix"/>. Varying = the per-request values, which key a cached list.
    /// </summary>
    private static (List<string> Where, DynamicParameters P, List<string?> Varying) LookupWhere(UiLookupDef lkp, UiRequestCtx ctx,
        Func<string, object?> param, string prefix)
    {
        var where = new List<string>();
        var p = new DynamicParameters();
        var varying = new List<string?>();
        var i = 0;
        foreach (var (f, value) in LookupFilterValues(lkp, ctx, param))
        {
            var col = Ident(f.Column);
            if (f.Op is "IS NULL" or "IS NOT NULL") { where.Add($"{col} {f.Op}"); continue; }
            var name = $"{prefix}{i++}";
            where.Add($"{col} {f.Op} :{name}");
            if (f.Value is null) varying.Add(value is null ? null : UiLookupRules.ValueText(value));
            p.Add(name, value);
        }
        if (lkp.CompanyColumn is { } cc) { where.Add($"{Ident(cc)} = :{prefix}_comp"); p.Add($"{prefix}_comp", ctx.CompCode); }
        return (where, p, varying);
    }

    /// <summary>Each filter entry of a lookup with the value it takes in this request (null for IS [NOT] NULL).</summary>
    private static IEnumerable<(UiFilterDef Filter, object? Value)> LookupFilterValues(UiLookupDef lkp, UiRequestCtx ctx, Func<string, object?> param) =>
        lkp.Filter.Select(f => (f, f.Op is "IS NULL" or "IS NOT NULL" ? null
            : f.Value ?? (f.Ctx is not null ? ctx.Get(f.Ctx) : f.Menu is not null ? ctx.Menu(f.Menu) : param(f.Param!))));

    public sealed record UiOption(string Value, string Label, IReadOnlyList<string>? Extras,
        [property: System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)] string? LabelAr = null);

    // ── Body → DB values ────────────────────────────────────────────────────

    /// <summary>
    /// Converts what the client sent into DB values, then fills defaults and mirrors. On update
    /// only sent fields are kept, so a caller can send a partial row. <paramref name="parent"/> is
    /// the header a line belongs to ({"parent":"ghLocnCode"} copies from it).
    /// </summary>
    private static (Dictionary<string, object?> Values, UiFieldError? Error) ReadValues(SrcPlan plan, Dictionary<string, JsonElement> body,
        UiRequestCtx ctx, bool isNew, SrcPlan? parentPlan, Dictionary<string, object?>? parent)
    {
        var values = new Dictionary<string, object?>(StringComparer.Ordinal);
        foreach (var f in plan.Fields)
        {
            if (!body.TryGetValue(f.Id, out var je) || je.ValueKind == JsonValueKind.Undefined)
            {
                // A toggle the caller didn't send is off — the same as the form's unticked box.
                if (isNew) values[f.Id] = f.FlagValues is { Count: 2 } fv && f.Default is null ? fv[1] : null;
                continue;
            }
            if (f.ReadOnly == "Y" && !plan.KeyFields.Contains(f)) { if (isNew) values[f.Id] = null; continue; }
            var (v, err) = ToDb(f, plan.Source.Columns[f.Column!], je);
            if (err is not null) return (values, err);
            values[f.Id] = v;
        }

        // Readonly-by-rule fields keep what the row already has: drop what was sent.
        foreach (var f in plan.Fields.Where(f => f.ReadOnlyRule is not null && values.ContainsKey(f.Id)))
            if (UiLogic.Truthy(UiLogic.Eval(f.ReadOnlyRule!.Value, Vars(plan, values, ctx, parentPlan, parent)))) values[f.Id] = null;

        // Defaults (create only) and mirrors — the same way the browser seeds them, so a client that
        // skips the form (API, import) still writes legal rows. Document numbers come later, in the save.
        foreach (var f in plan.Fields)
        {
            if (!values.TryGetValue(f.Id, out var cur) || cur is not (null or "")) continue;
            if (f.MirrorFrom is not null && values.TryGetValue(f.MirrorFrom, out var src) && src is not (null or ""))
                values[f.Id] = Fit(f, plan, src);
            else if (isNew && f.Default is { } d)
                values[f.Id] = DefaultValue(f, plan, d, ctx, values, parent);
        }
        return (values, null);
    }

    /// <summary>User-facing checks. Formula fields and document numbers are filled by the save itself, so they're skipped.</summary>
    private static UiFieldError? Validate(SrcPlan plan, Dictionary<string, object?> values, Func<string, object?> vars, bool isNew)
    {
        var generated = plan.Source.KeyGen != "NONE" ? plan.KeyFields[0] : null;
        foreach (var f in plan.Fields)
        {
            if (!values.TryGetValue(f.Id, out var v)) continue;
            // Same as the form: a field its visible rule hides can't be filled in, so it isn't required.
            if (f.VisibleRule is { } vis && !UiLogic.Truthy(UiLogic.Eval(vis, vars))) continue;
            var label = Label(f);
            var computed = f == generated || f.Calc is not null || (f.Default is { } d && IsDocNo(d));
            var required = !computed && (f.Required || plan.KeyFields.Contains(f)
                           || (f.RequiredRule is { } rr && UiLogic.Truthy(UiLogic.Eval(rr, vars))));
            if (required && v is null or "" && (isNew || values.ContainsKey(f.Id)))
                return new UiFieldError(f.Id, $"{label} is required.");
            if (v is string s)
            {
                if (f.MaxLength is { } max && s.Length > max) return new UiFieldError(f.Id, $"{label}: maximum {max} characters.");
                if (f.Pattern is { } pat && !Regex.IsMatch(s, pat)) return new UiFieldError(f.Id, $"{label} has an invalid format.");
            }
            if (v is decimal n)
            {
                if (f.Min is { } min && n < min) return new UiFieldError(f.Id, $"{label} must be at least {min.ToString(CultureInfo.InvariantCulture)}.");
                if (f.Max is { } mx && n > mx) return new UiFieldError(f.Id, $"{label} must be at most {mx.ToString(CultureInfo.InvariantCulture)}.");
            }
        }
        return null;
    }

    /// <summary>Server-side formulas (FLD_CALC on a column field) — authoritative over what the browser showed.</summary>
    private static void ApplyCalcs(SrcPlan plan, Dictionary<string, object?> values, Func<string, object?> vars)
    {
        foreach (var f in plan.Fields.Where(f => f.Calc is not null)) values[f.Id] = Calc(f, plan, vars);
    }

    private static object? Calc(UiFieldDef f, SrcPlan plan, Func<string, object?> vars)
    {
        var r = UiLogic.Eval(f.Calc!.Value, vars);
        return plan.Source.Columns[f.Column!].Kind switch
        {
            "number" => r switch
            {
                double d when !double.IsNaN(d) && !double.IsInfinity(d) => Math.Round((decimal)d, 6),
                decimal m => m,
                _ => null,
            },
            "date" => r switch
            {
                DateTime dt => dt,
                string s when DateTime.TryParse(s, CultureInfo.InvariantCulture, DateTimeStyles.None, out var dt) => dt,
                _ => null,
            },
            _ => r is null ? null : Convert.ToString(r, CultureInfo.InvariantCulture),
        };
    }

    private static (object? Value, UiFieldError? Error) ToDb(UiFieldDef f, UiColumnInfo col, JsonElement v)
    {
        var label = Label(f);
        if (v.ValueKind == JsonValueKind.Null) return (null, null);
        if (f.FlagValues is { Count: 2 } flags)
            return v.ValueKind switch
            {
                JsonValueKind.True => (flags[0], null),
                JsonValueKind.False => (flags[1], null),
                JsonValueKind.String when flags.Contains(v.GetString()!) => (v.GetString(), null),
                _ => (null, new UiFieldError(f.Id, $"{label} must be on or off.")),
            };
        switch (col.Kind)
        {
            case "number":
                if (v.ValueKind == JsonValueKind.Number) return (v.GetDecimal(), null);
                var ns = v.ValueKind == JsonValueKind.String ? v.GetString()!.Trim() : v.GetRawText();
                if (ns.Length == 0) return (null, null);
                return decimal.TryParse(ns, NumberStyles.Number, CultureInfo.InvariantCulture, out var d)
                    ? (d, null) : (null, new UiFieldError(f.Id, $"{label} must be a number."));
            case "date":
                var ds = v.ValueKind == JsonValueKind.String ? v.GetString()!.Trim() : "";
                if (ds.Length == 0) return (null, null);
                return DateTime.TryParseExact(ds, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var dt)
                       || DateTime.TryParse(ds, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out dt)
                    ? (dt, null) : (null, new UiFieldError(f.Id, $"{label} must be a date (yyyy-mm-dd)."));
            default:
                var s = v.ValueKind == JsonValueKind.String ? v.GetString()!.Trim()
                    : v.ValueKind is JsonValueKind.True or JsonValueKind.False or JsonValueKind.Number ? v.GetRawText() : null;
                if (string.IsNullOrEmpty(s)) return (null, null);
                return (f.Upper ? s.ToUpperInvariant() : s, null);
        }
    }

    /// <summary>A value copied from elsewhere, converted to this field's column type.</summary>
    private static object? Fit(UiFieldDef f, SrcPlan plan, object? src)
    {
        if (src is null) return null;
        return plan.Source.Columns[f.Column!].Kind switch
        {
            "string" => src is string s ? (f.Upper ? s.ToUpperInvariant() : s) : Convert.ToString(src, CultureInfo.InvariantCulture),
            "number" => src is decimal ? src : decimal.TryParse(Convert.ToString(src, CultureInfo.InvariantCulture), NumberStyles.Number, CultureInfo.InvariantCulture, out var d) ? d : null,
            "date" => src is DateTime ? src : DateTime.TryParse(Convert.ToString(src, CultureInfo.InvariantCulture), CultureInfo.InvariantCulture, DateTimeStyles.None, out var dt) ? dt : null,
            _ => src,
        };
    }

    private static string DefaultKind(JsonElement d) => d.EnumerateObject().First().Name;
    private static bool IsDocNo(JsonElement d) => DefaultKind(d) is "docNo" or "docNoOrMax";

    private static object? DefaultValue(UiFieldDef f, SrcPlan plan, JsonElement d, UiRequestCtx ctx,
        Dictionary<string, object?> values, Dictionary<string, object?>? parent)
    {
        var p = d.EnumerateObject().First();
        return p.Name switch
        {
            "const" => ToDb(f, plan.Source.Columns[f.Column!], p.Value).Value,
            "ctx" => Fit(f, plan, ctx.Get(p.Value.GetString()!)),
            "menu" => Fit(f, plan, ctx.Menu(p.Value.GetString()!)),
            "field" => values.GetValueOrDefault(p.Value.GetString()!),
            "parent" => Fit(f, plan, parent?.GetValueOrDefault(p.Value.GetString()!)),
            "today" => DateTime.Today,
            "now" => DateTime.Now,
            _ => null,   // docNo: assigned inside the save transaction
        };
    }

    /// <summary>
    /// Rule variables, in the shape the browser sees them (toggles as booleans, dates as text):
    /// own fields, "$ctx.x", "$parent.x" (a line's header) and "$sum:src.field" (sumOf over lines).
    /// </summary>
    private static Func<string, object?> Vars(SrcPlan plan, IDictionary<string, object?> values, UiRequestCtx ctx,
        SrcPlan? parentPlan = null, IDictionary<string, object?>? parent = null,
        Dictionary<string, List<Dictionary<string, object?>>>? lines = null, Action? onMissingLines = null) => name =>
    {
        if (name.StartsWith("$ctx.", StringComparison.Ordinal)) return ctx.Get(name[5..]);
        if (name.StartsWith("$parent.", StringComparison.Ordinal))
            return parentPlan is not null && parent is not null && parentPlan.ById.TryGetValue(name[8..], out var pf) && parent.TryGetValue(pf.Id, out var pv)
                ? FromDb(pf, parentPlan.Source.Columns[pf.Column!], pv) : null;
        if (name.StartsWith("$sum:", StringComparison.Ordinal))
        {
            var dot = name.IndexOf('.', 5);
            var (src, fid) = (name[5..dot], name[(dot + 1)..]);
            if (lines is null || !lines.TryGetValue(src, out var rows)) { onMissingLines?.Invoke(); return 0m; }
            return rows.Sum(r => r.GetValueOrDefault(fid) is decimal m ? m : 0m);
        }
        if (!values.TryGetValue(name, out var v) || !plan.ById.TryGetValue(name, out var f)) return null;
        return FromDb(f, plan.Source.Columns[f.Column!], v);
    };

    /// <summary>
    /// A line grid's values worked out as the user types (an invoice line's value and tax): the line formulas, then the
    /// screen hook's own line computation (<see cref="IScreenHook.PreviewLinesAsync"/>), in a transaction that is rolled
    /// back. Body as a save's: the header fields and "_lines": { source: [rows] }. Returns, per line in order, only the
    /// fields the hook previews (null for a line that can't be read yet); "off" when the screen previews nothing.
    /// </summary>
    public async Task<UiDataResult> PreviewLinesAsync(UiScreenDef def, UiRequestCtx ctx, string? id, string source,
        Dictionary<string, JsonElement> body, CancellationToken ct)
    {
        var hook = Hook(def);
        var screen = Plan(def);
        var main = screen.Main;
        var lp = screen.Lines.FirstOrDefault(l => l.Source.Id == source && l.Source.Role == "LINE");
        // "off": this grid has nothing to preview, so the browser stops asking.
        if (hook is null || hook.PreviewFields.Count == 0 || lp is null) return UiDataResult.Ok(new { lines = Array.Empty<object>(), off = true });
        var isNew = string.IsNullOrEmpty(id);

        var current = new Dictionary<string, object?>(StringComparer.Ordinal);
        if (!isNew)
        {
            if (!TryKeys(main, id!, out var keys)) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");
            var raw = await LoadRawAsync(main, ctx, keys, ct);
            if (raw is null) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");
            foreach (var f in main.Fields) current[f.Id] = raw.TryGetValue(f.Column!, out var v) && v is not DBNull ? v : null;
        }
        var (header, herr) = ReadValues(main, body, ctx, isNew, null, null);
        if (herr is not null) return UiDataResult.Ok(new { lines = Array.Empty<object>() });
        foreach (var (k, v) in header) if (isNew || !main.KeyFields.Any(f => f.Id == k)) current[k] = v;
        if (main.Source.CompanyColumn is { } compCol && main.ByColumn.TryGetValue(compCol, out var compField)) current[compField.Id] = ctx.CompCode;

        // The lines as typed; one that can't be read yet (no item, a letter in a number) is left out of the computation.
        var rows = new List<Dictionary<string, object?>?>();
        if (body.TryGetValue(LinesKey, out var lj) && lj.ValueKind == JsonValueKind.Object && lj.TryGetProperty(source, out var arr) && arr.ValueKind == JsonValueKind.Array)
            foreach (var el in arr.EnumerateArray())
            {
                if (el.ValueKind != JsonValueKind.Object) { rows.Add(null); continue; }
                var (rv, rerr) = ReadValues(lp, el.EnumerateObject().ToDictionary(p => p.Name, p => p.Value, StringComparer.Ordinal), ctx, isNew: true, main, current);
                rows.Add(rerr is null ? rv : null);
            }
        var live = rows.OfType<Dictionary<string, object?>>().ToList();
        if (live.Count > 0)
        {
            await using var tx = await _db.Database.BeginTransactionAsync(ct);
            try
            {
                foreach (var r in live) ApplyCalcs(lp, r, Vars(lp, r, ctx, main, current));
                var hctx = new UiHookContext(def, _sql, ctx.UserId, ctx.CompCode, isNew) { Body = body };
                await hook.PreviewLinesAsync(hctx, new UiDocument { Header = header, Lines = new() { [source] = live }, Current = current });
            }
            catch (Exception ex) when (ex is not OperationCanceledException) { return UiDataResult.Ok(new { lines = Array.Empty<object>() }); }
            finally { await tx.RollbackAsync(CancellationToken.None); }
        }
        return UiDataResult.Ok(new
        {
            // A previewed field may have no column (an order line's tax, shown but kept in the tax table): sent as worked out.
            lines = rows.Select(r => r?.Where(kv => hook.PreviewFields.Contains(kv.Key)).ToDictionary(kv => kv.Key,
                kv => lp.ById.TryGetValue(kv.Key, out var pf) ? FromDb(pf, lp.Source.Columns[pf.Column!], kv.Value) : kv.Value,
                StringComparer.Ordinal)).ToList(),
        });
    }

    /// <summary>
    /// A line cell's breakdown (FLD_DETAIL): the rows of its table for one STORED line of one stored document — the
    /// document by its id (company-scoped like any read), the line by its key under that document. The conditions are
    /// bound from those stored rows, never from the request, so a detail can only show what belongs to a line the user
    /// can open. Rows come back as arrays in the detail's column order (at most 200).
    /// </summary>
    public async Task<UiDataResult> LineDetailAsync(UiScreenDef def, UiRequestCtx ctx, string id, string source, string fieldId,
        string row, CancellationToken ct)
    {
        var f = def.Fields.FirstOrDefault(x => x.Source == source && x.Id == fieldId);
        if (f?.Detail is not { From: { } from } d) return UiDataResult.NotFound($"'{source}.{fieldId}' has no detail.");
        var screen = Plan(def);
        var lp = screen.Lines.FirstOrDefault(l => l.Source.Id == source);
        if (lp is null) return UiDataResult.NotFound($"No lines '{source}'.");
        if (!TryKeys(screen.Main, id, out var keys)) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");
        var head = await LoadRawAsync(screen.Main, ctx, keys, ct);
        if (head is null) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");
        if (!TryKeys(lp, row, out var lineKeys)) return UiDataResult.NotFound("No such line.");
        var (lw, lprm) = LinkWhere(lp, head);
        AddKeyWhere(lp, lineKeys, lw, lprm);
        var line = (await QueryRows($"SELECT {lp.SelectCols} FROM {lp.Table}{Where(lw)}", lprm, ct)).FirstOrDefault();
        if (line is null) return UiDataResult.NotFound("No such line.");

        object? Raw(SrcPlan plan, IDictionary<string, object?> raw, string field) =>
            plan.ById.TryGetValue(field, out var pf) && raw.TryGetValue(pf.Column!, out var v) && v is not DBNull ? v : null;
        object? Bind(JsonElement spec)
        {
            var p = spec.EnumerateObject().First();
            return p.Name switch
            {
                "field" => Raw(lp, line, p.Value.GetString()!),
                "parent" => Raw(screen.Main, head, p.Value.GetString()!),
                "ctx" => ctx.Get(p.Value.GetString()!),
                "menu" => ctx.Menu(p.Value.GetString()!),
                _ => p.Value.ValueKind switch
                {
                    JsonValueKind.Number => p.Value.GetDecimal(),
                    JsonValueKind.String => p.Value.GetString(),
                    JsonValueKind.True => "Y",
                    JsonValueKind.False => "N",
                    _ => null,
                },
            };
        }
        var prm = new DynamicParameters();
        var where = d.Where.Select((w, i) => { prm.Add($"w{i}", Bind(w.Value)); return $"{Ident(w.Name!)} = :w{i}"; }).ToList();
        var cols = string.Join(", ", d.Cols.Select(c => Ident(c.Column)));
        var order = d.Order is { } o ? $" ORDER BY {Ident(o)}" : "";
        var rows = await QueryRows($"SELECT {cols} FROM {Ident(from)}{Where(where)}{order} FETCH FIRST 200 ROWS ONLY", prm, ct);
        return UiDataResult.Ok(new
        {
            rows = rows.Select(r => d.Cols.Select(c => r.TryGetValue(c.Column, out var v) ? v is DBNull ? null : v is string str ? str.TrimEnd() : v : null).ToList()).ToList(),
        });
    }

    /// <summary>
    /// A server value (FLD_SERVER) for the form as it stands: the function / procedure / view the field names, its arguments
    /// bound from the values sent (by that field's type), the context and the menu. Runs in a transaction that is rolled
    /// back, so a called routine can't leave anything behind.
    /// </summary>
    public async Task<UiDataResult> ServerValueAsync(UiScreenDef def, UiRequestCtx ctx, string fieldId, Dictionary<string, JsonElement> values, CancellationToken ct)
    {
        var f = def.Fields.FirstOrDefault(x => x.Source == "main" && x.Id == fieldId && x.Server is not null);
        if (f?.Server is not { } s) return UiDataResult.NotFound($"'{fieldId}' has no server value.");
        var plan = Plan(def).Main;

        object? FieldValue(string id)
        {
            if (!values.TryGetValue(id, out var v) || v.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined) return null;
            var kind = plan.ById.TryGetValue(id, out var pf) && pf.Column is not null ? plan.Source.Columns[pf.Column].Kind : null;
            var text = v.ValueKind == JsonValueKind.String ? v.GetString() : v.GetRawText();
            if (string.IsNullOrEmpty(text)) return null;
            return kind switch
            {
                "number" => decimal.TryParse(text, NumberStyles.Number, CultureInfo.InvariantCulture, out var d) ? d : null,
                "date" => DateTime.TryParse(text, CultureInfo.InvariantCulture, DateTimeStyles.None, out var dt) ? dt : null,
                _ => v.ValueKind == JsonValueKind.True ? "Y" : v.ValueKind == JsonValueKind.False ? "N" : text,
            };
        }
        object? Bind(JsonElement spec)
        {
            var p = spec.EnumerateObject().First();
            return p.Name switch
            {
                "field" => FieldValue(p.Value.GetString()!),
                "ctx" => ctx.Get(p.Value.GetString()!),
                "menu" => ctx.Menu(p.Value.GetString()!),
                "today" => DateTime.Today,
                "now" => DateTime.Now,
                _ => p.Value.ValueKind switch
                {
                    JsonValueKind.Number => p.Value.GetDecimal(),
                    JsonValueKind.String => p.Value.GetString(),
                    JsonValueKind.True => "Y",
                    JsonValueKind.False => "N",
                    _ => null,
                },
            };
        }

        var prm = new DynamicParameters();
        object? value;
        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            if (s.Call is { } call)
            {
                var args = s.Args.Select((a, i) => { prm.Add($"a{i}", Bind(a.Value)); return a.Name is null ? $":a{i}" : $"{Ident(a.Name)} => :a{i}"; }).ToList();
                if (s.IsProcedure)
                {
                    var (type, size) = s.OutKind switch { "number" => (System.Data.DbType.Decimal, (int?)null), "date" => (System.Data.DbType.Date, null), _ => (System.Data.DbType.String, 4000) };
                    prm.Add("ui_out", dbType: type, direction: System.Data.ParameterDirection.Output, size: size);
                    await _sql.ExecuteAsync($"BEGIN {Ident(call)}({string.Join(", ", args.Append($"{Ident(s.Out!)} => :ui_out"))}); END;", prm, ct);
                    value = prm.Get<object?>("ui_out");
                }
                else value = await _sql.ExecuteScalarAsync<object?>($"SELECT {Ident(call)}({string.Join(", ", args)}) FROM DUAL", prm, ct);
            }
            else
            {
                var where = s.Where.Select((w, i) => { prm.Add($"w{i}", Bind(w.Value)); return $"{Ident(w.Name!)} = :w{i}"; }).ToList();
                value = await _sql.ExecuteScalarAsync<object?>($"SELECT {Ident(s.Value!)} FROM {Ident(s.From!)}{Where(where)} FETCH FIRST 1 ROWS ONLY", prm, ct);
            }
        }
        catch (Exception ex) when (OracleError(Plan(def), ex) is { } err) { return UiDataResult.Bad(err); }
        finally { await tx.RollbackAsync(CancellationToken.None); }

        // ODP.NET can hand OUT values back as its own types (OracleDecimal, OracleDate …): take their .NET value.
        if (value is not null && value.GetType().Namespace?.StartsWith("Oracle.", StringComparison.Ordinal) == true)
        {
            var t = value.GetType();
            value = t.GetProperty("IsNull")?.GetValue(value) is true ? null : t.GetProperty("Value")?.GetValue(value) ?? value.ToString();
        }

        return UiDataResult.Ok(new
        {
            value = value switch
            {
                null or DBNull => null,
                DateTime d => d.ToString(d.TimeOfDay == TimeSpan.Zero ? "yyyy-MM-dd" : "yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture),
                decimal or int or long or double => Convert.ToDecimal(value, CultureInfo.InvariantCulture),
                _ => (object?)Convert.ToString(value, CultureInfo.InvariantCulture),
            },
        });
    }

    /// <summary>The field ids a JSON-Logic expression reads ({"var":"x"}; $ctx / $parent / $sum names left out).</summary>
    internal static IEnumerable<string> LogicVars(JsonElement e)
    {
        switch (e.ValueKind)
        {
            case JsonValueKind.Array:
                foreach (var x in e.EnumerateArray()) foreach (var v in LogicVars(x)) yield return v;
                break;
            case JsonValueKind.Object:
                foreach (var p in e.EnumerateObject())
                {
                    if (p.Name == "var")
                    {
                        var name = p.Value.ValueKind == JsonValueKind.String ? p.Value.GetString()
                            : p.Value.ValueKind == JsonValueKind.Array && p.Value.GetArrayLength() > 0 && p.Value[0].ValueKind == JsonValueKind.String ? p.Value[0].GetString() : null;
                        if (name is not null && !name.StartsWith('$')) yield return name;
                    }
                    foreach (var v in LogicVars(p.Value)) yield return v;
                }
                break;
        }
    }

    // ── DB → client ─────────────────────────────────────────────────────────

    private static Dictionary<string, object?> ToClientRow(SrcPlan plan, IEnumerable<UiFieldDef> fields, IDictionary<string, object?> raw)
    {
        var row = new Dictionary<string, object?>(StringComparer.Ordinal);
        foreach (var f in fields)
            row[f.Id] = FromDb(f, plan.Source.Columns[f.Column!], raw.TryGetValue(f.Column!, out var v) ? v : null);
        return row;
    }

    private static Dictionary<string, object?> ToClientValues(SrcPlan plan, Dictionary<string, object?> values) =>
        values.Where(kv => plan.ById.ContainsKey(kv.Key))
              .ToDictionary(kv => kv.Key, kv => FromDb(plan.ById[kv.Key], plan.Source.Columns[plan.ById[kv.Key].Column!], kv.Value), StringComparer.Ordinal);

    private static object? FromDb(UiFieldDef f, UiColumnInfo col, object? v)
    {
        if (v is DBNull) v = null;
        if (f.FlagValues is { Count: 2 } flags) return v is not null && string.Equals(v.ToString()?.Trim(), flags[0], StringComparison.Ordinal);
        return v switch
        {
            null => null,
            DateTime dt => f.Widget == "datetime" ? dt.ToString("yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture) : dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            string s when col.DataType is "CHAR" or "NCHAR" => s.TrimEnd(),
            _ => v,
        };
    }

    // ── SQL plans ───────────────────────────────────────────────────────────

    /// <summary>One source's prebuilt SQL pieces. Lines carry how they link to their header.</summary>
    private sealed class SrcPlan
    {
        public required UiSourceDef Source { get; init; }
        public required string Table { get; init; }
        /// <summary>This source's fields that are backed by a column.</summary>
        public required IReadOnlyList<UiFieldDef> Fields { get; init; }
        public required IReadOnlyDictionary<string, UiFieldDef> ById { get; init; }
        public required IReadOnlyDictionary<string, UiFieldDef> ByColumn { get; init; }
        public required IReadOnlyList<UiFieldDef> KeyFields { get; init; }
        public required IReadOnlyList<UiFieldDef> ListFields { get; init; }
        /// <summary>List columns worked out by a formula over the row (a status: Posted / Confirmed / Approved / Draft).</summary>
        public IReadOnlyList<UiFieldDef> ListCalcs { get; init; } = [];
        public required string SelectCols { get; init; }
        public required string ListCols { get; init; }
        public required string OrderBy { get; init; }
        public required IReadOnlyList<string> SearchCols { get; init; }
        public bool CountTotal { get; init; }
        /// <summary>Line sources: child column = the header field it copies.</summary>
        public IReadOnlyList<(string Column, UiFieldDef ParentField)> Links { get; init; } = [];
    }

    private sealed record ScreenPlan(SrcPlan Main, IReadOnlyList<SrcPlan> Lines);

    private static ScreenPlan Plan(UiScreenDef def) => Plans.GetValue(def, BuildPlan);

    private static ScreenPlan BuildPlan(UiScreenDef def)
    {
        var main = BuildSource(def, def.Sources.Single(s => s.Role == "MAIN"), null);
        var lines = def.Sources.Where(s => s.Role != "MAIN" && s.ParentSource == main.Source.Id)
            .Select(s => BuildSource(def, s, main)).ToList();
        return new ScreenPlan(main, lines);
    }

    private static SrcPlan BuildSource(UiScreenDef def, UiSourceDef src, SrcPlan? parent)
    {
        var fields = def.Fields.Where(f => f.Source == src.Id && f.Column is not null).ToList();
        foreach (var c in fields.Select(f => f.Column!).Append(src.Table)) Ident(c);
        var byColumn = fields.GroupBy(f => f.Column!).ToDictionary(g => g.Key, g => g.First(), StringComparer.Ordinal);
        var keyFields = src.KeyColumns.Select(k => byColumn[k]).ToList();

        // The list needs its columns plus what addresses and labels a row (and compCode, which
        // MasterPage uses to scope company masters to the active company).
        // A list column with a formula and no column of its own is worked out per row from the fields it reads,
        // so those come along (they are fields of this screen; the client shows only list columns).
        var listCalcs = def.Fields.Where(f => f.Source == src.Id && f.Column is null && f.Calc is not null && f.InList).ToList();
        var calcVars = listCalcs.SelectMany(f => LogicVars(f.Calc!.Value)).ToHashSet(StringComparer.Ordinal);
        var list = fields.Where(f => f.InList || keyFields.Contains(f) || f.Id == def.DisplayField || f.Id == "compCode" || calcVars.Contains(f.Id))
                         .OrderBy(f => f.ListSeq ?? int.MaxValue).ToList();
        var display = parent is null ? fields.FirstOrDefault(f => f.Id == def.DisplayField) : null;
        var order = src.OrderBy.Count > 0
            ? src.OrderBy.Select(o => $"{fields.First(f => f.Id == o.Field).Column}{(o.Desc ? " DESC" : "")}")
            : display is not null && src.Columns[display.Column!].Kind == "string" ? [$"UPPER({display.Column})"] : [];
        var orderBy = string.Join(", ", order.Concat(keyFields.Select(k => k.Column!)).Distinct());

        var searchable = fields.Where(f => f.Searchable).ToList();
        if (searchable.Count == 0) searchable = list.Where(f => src.Columns[f.Column!].Kind == "string").ToList();

        return new SrcPlan
        {
            Source = src, Table = src.Table, Fields = fields, ById = fields.ToDictionary(f => f.Id, StringComparer.Ordinal),
            ByColumn = byColumn, KeyFields = keyFields, ListFields = list, ListCalcs = listCalcs,
            SelectCols = string.Join(", ", fields.Select(f => f.Column).Distinct()),
            ListCols = string.Join(", ", list.Select(f => f.Column).Distinct()),
            OrderBy = orderBy, SearchCols = searchable.Select(f => f.Column!).Distinct().ToList(),
            CountTotal = (src.RowEstimate ?? 0) <= CountTotalUpTo,
            Links = parent is null ? [] : src.Links.Select(l => (l.Column, parent.ByColumn[l.ParentColumn])).ToList(),
        };
    }

    private static (List<string> Where, DynamicParameters P) BaseWhere(UiSourceDef src, UiRequestCtx ctx)
    {
        var where = new List<string>();
        var p = new DynamicParameters();
        var i = 0;
        foreach (var f in src.Filter)
        {
            var col = Ident(f.Column);
            if (f.Op is "IS NULL" or "IS NOT NULL") { where.Add($"{col} {f.Op}"); continue; }
            var name = $"s{i++}";
            where.Add($"{col} {f.Op} :{name}");
            p.Add(name, f.Value ?? (f.Ctx is not null ? ctx.Get(f.Ctx) : ctx.Menu(f.Menu!)));
        }
        if (src.CompanyColumn is { } cc) { where.Add($"{Ident(cc)} = :ctx_comp"); p.Add("ctx_comp", ctx.CompCode); }
        return (where, p);
    }

    /// <summary>A screen whose filter or defaults read the menu's params can only be used from that menu.</summary>
    private static UiFieldError? MissingMenu(SrcPlan main, UiRequestCtx ctx)
    {
        var needed = main.Source.Filter.Where(f => f.Menu is not null).Select(f => f.Menu!)
            .Concat(main.Fields.Where(f => f.Default is { } d && DefaultKind(d) == "menu").Select(f => f.Default!.Value.EnumerateObject().First().Value.GetString()!));
        var missing = needed.FirstOrDefault(n => string.IsNullOrEmpty(ctx.Menu(n)));
        return missing is null ? null : new UiFieldError(null, $"Open this screen from its menu — it needs the menu's '{missing}'.");
    }

    private static (List<string> Where, DynamicParameters P) LinkWhere(SrcPlan line, IDictionary<string, object?> parentRaw)
    {
        var where = new List<string>();
        var p = new DynamicParameters();
        for (var i = 0; i < line.Links.Count; i++)
        {
            where.Add($"{line.Links[i].Column} = :lk{i}");
            p.Add($"lk{i}", parentRaw.TryGetValue(line.Links[i].ParentField.Column!, out var v) && v is not DBNull ? v : null);
        }
        return (where, p);
    }

    private static void AddKeyWhere(SrcPlan plan, IReadOnlyList<object?> keys, List<string> where, DynamicParameters p)
    {
        for (var i = 0; i < plan.KeyFields.Count; i++)
        {
            where.Add($"{plan.KeyFields[i].Column} = :k{i}");
            p.Add($"k{i}", keys[i]);
        }
    }

    private async Task<IDictionary<string, object?>?> LoadRawAsync(SrcPlan plan, UiRequestCtx ctx, IReadOnlyList<object?> keys, CancellationToken ct)
    {
        var (where, p) = BaseWhere(plan.Source, ctx);
        AddKeyWhere(plan, keys, where, p);
        return (await QueryRows($"SELECT {plan.SelectCols} FROM {plan.Table}{Where(where)}", p, ct)).FirstOrDefault();
    }

    /// <summary>All the keys a save needs in ONE round trip: n sequence values, or MAX+1 … MAX+n.</summary>
    private async Task<List<decimal>> NextKeysAsync(SrcPlan plan, int n, CancellationToken ct)
    {
        var col = plan.KeyFields[0].Column!;
        if (plan.Source.KeyGen.StartsWith("SEQ:", StringComparison.Ordinal))
            return (await _sql.QueryAsync<decimal>($"SELECT {Ident(plan.Source.KeyGen[4..])}.NEXTVAL FROM DUAL CONNECT BY LEVEL <= :n", new { n }, ct)).ToList();
        var max = await _sql.ExecuteScalarAsync<decimal>($"SELECT NVL(MAX({col}), 0) FROM {plan.Table}", ct: ct);
        return Enumerable.Range(1, n).Select(i => max + i).ToList();
    }

    /// <summary>
    /// Inserts rows with one single-table INSERT … SELECT … UNION ALL per chunk (rows that fill the
    /// same columns share a statement). Nulls are left out so column defaults apply;
    /// <paramref name="fixedCols"/> (a line's link to its header) and the company/audit columns are
    /// stamped on every row. Row triggers fire per row and statement triggers once, exactly as for
    /// a plain INSERT — a multi-table INSERT ALL broke compound triggers that keep state across the
    /// statement (TRG_UPD_OT_SO_HEAD_TOT: ORA-01001).
    /// </summary>
    private async Task InsertRowsAsync(SrcPlan plan, IReadOnlyList<Dictionary<string, object?>> rows,
        IReadOnlyList<(string Column, object? Value)> fixedCols, UiRequestCtx ctx, CancellationToken ct)
    {
        foreach (var chunk in rows.Chunk(InsertChunk))
        {
            var b = 0;
            var built = new List<(string Cols, string Vals, List<(string Name, object? Value)> Binds)>();
            foreach (var row in chunk)
            {
                var cols = new List<string>();
                var vals = new List<string>();
                var binds = new List<(string, object?)>();
                void Bind(string col, object? v) { cols.Add(col); vals.Add($":b{b}"); binds.Add(($"b{b++}", v)); }
                foreach (var (col, v) in fixedCols) Bind(col, v);
                foreach (var f in plan.Fields)
                    if (row.GetValueOrDefault(f.Id) is { } v && !cols.Contains(f.Column!) && f.Column != plan.Source.CompanyColumn) Bind(f.Column!, v);
                if (plan.Source.CompanyColumn is { } cc && !cols.Contains(cc)) Bind(cc, ctx.CompCode);
                if (plan.Source.Audit.CreatedBy is { } cb && !cols.Contains(cb)) Bind(cb, Uid(ctx));
                if (plan.Source.Audit.CreatedAt is { } ca && !cols.Contains(ca)) { cols.Add(ca); vals.Add("SYSDATE"); }
                built.Add((string.Join(", ", cols), string.Join(", ", vals), binds));
            }
            foreach (var g in built.GroupBy(r => r.Cols))
            {
                var p = new DynamicParameters();
                foreach (var (name, v) in g.SelectMany(r => r.Binds)) p.Add(name, v);
                var sql = new StringBuilder($"INSERT INTO {plan.Table} ({g.Key})");
                if (g.Count() == 1) sql.Append($" VALUES ({g.First().Vals})");
                else sql.Append('\n').AppendJoin("\nUNION ALL ", g.Select(r => $"SELECT {r.Vals} FROM DUAL"));
                await _sql.ExecuteAsync(sql.ToString(), p, ct);
            }
        }
    }

    /// <summary>Splits a row id ("001~D01" for a composite key) into typed key values.</summary>
    private static bool TryKeys(SrcPlan plan, string id, out List<object?> keys)
    {
        keys = [];
        var parts = id.Split('~');
        if (parts.Length != plan.KeyFields.Count) return false;
        for (var i = 0; i < parts.Length; i++)
        {
            // A date part (a supplier item's effective-from date) is read back as a date — see UiRowKeys.
            if (!UiRowKeys.TryParse(parts[i], plan.Source.Columns[plan.KeyFields[i].Column!].Kind, out var key)) return false;
            keys.Add(key);
        }
        return true;
    }

    private static string RowId(SrcPlan plan, Dictionary<string, object?> values) =>
        string.Join("~", plan.KeyFields.Select(f => UiRowKeys.Part(values.GetValueOrDefault(f.Id))));

    /// <summary>A stored row's key from its raw column values — CHAR padding kept, so it binds back to exactly that row.</summary>
    private static string StoredRowId(SrcPlan plan, IDictionary<string, object?> raw) =>
        string.Join("~", plan.KeyFields.Select(f => UiRowKeys.Part(raw.TryGetValue(f.Column!, out var v) ? v : null)));

    /// <summary>
    /// A CHILD row's link columns hold its parent's values (a payment term's customer code), so its key
    /// and required checks see them. A parent value not known yet (a generated key on create) is left
    /// out here and stamped at insert, as the link's fixed column.
    /// </summary>
    private static void FillLinks(SrcPlan lp, Dictionary<string, object?> row, Dictionary<string, object?> parent)
    {
        foreach (var (col, pf) in lp.Links)
        {
            if (!lp.ByColumn.TryGetValue(col, out var lf)) continue;
            if (parent.GetValueOrDefault(pf.Id) is { } v and not "") row[lf.Id] = v;
            else row.Remove(lf.Id);
        }
    }

    private static string Ident(string name) =>
        IdentRx().IsMatch(name) ? name : throw new InvalidOperationException($"'{name}' is not a valid Oracle identifier.");

    private static string Where(List<string> where) => where.Count == 0 ? "" : " WHERE " + string.Join(" AND ", where);

    private static string Label(UiFieldDef f) => f.Label.En ?? f.Id;

    private static string MinRowsMessage(SrcPlan lp) =>
        lp.Source.MinRows == 1 ? "At least one line is required." : $"At least {lp.Source.MinRows} lines are required.";

    private static UiFieldError LineError(SrcPlan lp, int index, UiFieldError e) =>
        new($"{lp.Source.Id}.{index}.{e.Field}", $"Line {index + 1}: {e.Message}");

    private static string Text(object? v) => v switch
    {
        null or DBNull => "",
        decimal d => d.ToString(CultureInfo.InvariantCulture),
        DateTime dt => dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
        _ => v.ToString()!.TrimEnd(),
    };

    private static string Uid(UiRequestCtx ctx) => string.IsNullOrWhiteSpace(ctx.UserId) ? "SYSTEM" : ctx.UserId.Length <= 10 ? ctx.UserId : ctx.UserId[..10];

    private IScreenHook? Hook(UiScreenDef def) => def.Hook is null ? null : _hooks.GetValueOrDefault(def.Hook);

    private async Task<List<IDictionary<string, object?>>> QueryRows(string sql, DynamicParameters p, CancellationToken ct) =>
        (await _sql.QueryAsync<dynamic>(sql, p, ct)).Select(r => (IDictionary<string, object?>)r).ToList();

    // ── Oracle errors → a message under the right field (same rules as MasterController) ─

    private static UiFieldError? OracleError(ScreenPlan screen, Exception ex)
    {
        if (ex.GetType().FullName != "Oracle.ManagedDataAccess.Client.OracleException") return null;
        var msg = ex.Message;
        const string Qualified = "\"[^\"]+\"\\.\"([^\"]+)\"\\.\"([^\"]+)\"";
        (string? Field, string Label) Describe(string table, string column)
        {
            foreach (var p in screen.Lines.Prepend(screen.Main))
                if (p.Table == table && p.ByColumn.TryGetValue(column, out var f))
                    return (p == screen.Main ? f.Id : $"{p.Source.Id}.{f.Id}", Label(f));
            return (null, column);
        }

        var tooLong = Regex.Match(msg, $"ORA-12899.*?{Qualified}.*?actual: (\\d+), maximum: (\\d+)");
        if (tooLong.Success)
        {
            var (field, label) = Describe(tooLong.Groups[1].Value, tooLong.Groups[2].Value);
            return new UiFieldError(field, $"{label} is too long — {tooLong.Groups[3].Value} characters given, maximum {tooLong.Groups[4].Value}.");
        }
        var notNull = Regex.Match(msg, $"ORA-01400.*?{Qualified}");
        if (notNull.Success)
        {
            var (field, label) = Describe(notNull.Groups[1].Value, notNull.Groups[2].Value);
            return new UiFieldError(field, $"{label} is required.");
        }
        var cons = Regex.Match(msg, @"ORA-0(?:0001|229[12]):[^(]*\(([^)]*)\)");
        var name = cons.Success ? $" (constraint {cons.Groups[1].Value})" : "";
        if (msg.Contains("ORA-00001")) return new UiFieldError(null, $"That record already exists{name}.");
        if (msg.Contains("ORA-02291")) return new UiFieldError(null, $"A referenced record does not exist{name}.");
        if (msg.Contains("ORA-02292")) return new UiFieldError(null, $"This record is still referenced elsewhere{name}.");
        // A CHECK constraint — possibly on another table a trigger updated (e.g. invoicing more than a sales order line has left).
        var check = Regex.Match(msg, @"ORA-02290:[^(]*\(([^)]*)\)");
        if (check.Success) return new UiFieldError(null, $"The database refused a value (check constraint {check.Groups[1].Value}).");
        // Anything a legacy trigger raised (RAISE_APPLICATION_ERROR) is meant for the user.
        var app = Regex.Match(msg, @"ORA-20\d{3}: (.+?)(?:\r?\nORA-|$)", RegexOptions.Singleline);
        return app.Success ? new UiFieldError(null, app.Groups[1].Value.Trim()) : null;
    }
}
