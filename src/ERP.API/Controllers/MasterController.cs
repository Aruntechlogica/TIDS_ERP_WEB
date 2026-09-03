using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ERP.API.Masters;
using ERP.Application.Common.Interfaces;
using ERP.Domain.Entities;
using ERP.Persistence;

namespace ERP.API.Controllers;

/// <summary>
/// One generic CRUD endpoint that serves every master registered in <see cref="MasterRegistry"/>.
/// A master screen therefore needs no bespoke controller: register the entity + fields once, and the
/// frontend <c>MasterPage</c> drives all of list/create/edit/delete through here.
///
/// Safety: table and column identifiers are never taken from the request — only registered CLR
/// properties are read/written, and EF maps them to the real Oracle columns (ERPDbContext). Values are
/// bound as EF parameters. Oracle has no boolean type, so 'Y'/'N' flag columns are surfaced as bools.
/// </summary>
[Authorize]
[ApiController]
[Route("api/master")]
public class MasterController : ControllerBase
{
    private readonly ERPDbContext _db;
    private readonly ICurrentUserService _currentUser;

    // Concrete ERPDbContext (not IApplicationDbContext) — the non-generic Set(Type)/FindAsync live on DbContext.
    public MasterController(ERPDbContext db, ICurrentUserService currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    // ── List ────────────────────────────────────────────────────────────
    /// <param name="includeFrozen">
    /// Kept for callers that still pass it; every row is returned either way. Delete
    /// removes rows outright, so the freeze flag is now just an ordinary field that
    /// marks a record inactive — it no longer hides anything.
    /// </param>
    [HttpGet("{key}")]
    public IActionResult List(string key, [FromQuery] bool includeFrozen = true)
    {
        if (!MasterRegistry.TryGet(key, out var def)) return NotFound($"Unknown master '{key}'.");

        var displayKey = Camel(def.DisplayProp);

        // When the master declares a trimmed list (ListProps), read ONLY those columns
        // from the DB — never the whole row. For a wide table like OM_ITEM this avoids
        // pulling large text columns (ITEM_DESC, long names) for hundreds of rows.
        List<Dictionary<string, object?>> rows;
        if (def.ListProps is not null)
        {
            rows = LoadListProjected(def)
                .OrderBy(r => (r.TryGetValue(displayKey, out var v) ? v as string : null) ?? string.Empty,
                         StringComparer.OrdinalIgnoreCase)
                .ToList();
        }
        else
        {
            var display = Prop(def, def.DisplayProp);
            var all = LoadAll(def.EntityType);
            rows = all
                .OrderBy(e => display.GetValue(e) as string ?? string.Empty, StringComparer.OrdinalIgnoreCase)
                .Select(e => ToListDict(def, e))
                .ToList();
        }

        return Ok(rows);
    }

    // ── Paged list ──────────────────────────────────────────────────────
    // Returns { rows, total } for one page. Used by the main list screen so wide
    // tables load 30 rows at a time (infinite scroll) with server-side search. Small
    // masters and child grids keep using the plain list above.
    [HttpGet("{key}/page")]
    public IActionResult Page(string key, [FromQuery] string? search, [FromQuery] int offset = 0, [FromQuery] int limit = 30)
    {
        if (!MasterRegistry.TryGet(key, out var def)) return NotFound($"Unknown master '{key}'.");
        if (offset < 0) offset = 0;
        if (limit is <= 0 or > 500) limit = 30;
        var q = (search ?? string.Empty).Trim();

        // Projected masters (e.g. Item): page + search in the database. No exact total
        // (COUNT is a full scan) — the client uses hasMore for its "load more" gate.
        if (def.ListProps is not null)
        {
            var (rows, hasMore) = LoadListPage(def, q, offset, limit);
            return Ok(new { rows, total = (int?)null, hasMore });
        }

        // Small masters: load, project, filter and slice in memory — cheap, so an exact
        // total is fine here. Same response shape keeps the client code uniform.
        var display = Prop(def, def.DisplayProp);
        var all = LoadAll(def.EntityType)
            .OrderBy(e => display.GetValue(e) as string ?? string.Empty, StringComparer.OrdinalIgnoreCase)
            .Select(e => ToListDict(def, e));
        var list = q.Length == 0
            ? all.ToList()
            : all.Where(d => d.Values.Any(v => v is string s && s.Contains(q, StringComparison.OrdinalIgnoreCase))).ToList();
        var pageRows = list.Skip(offset).Take(limit).ToList();
        return Ok(new { rows = pageRows, total = (int?)list.Count, hasMore = offset + limit < list.Count });
    }

    // ── Single ──────────────────────────────────────────────────────────
    [HttpGet("{key}/{id}")]
    public async Task<IActionResult> Get(string key, string id)
    {
        if (!MasterRegistry.TryGet(key, out var def)) return NotFound($"Unknown master '{key}'.");

        var entity = await FindAsync(def, id);
        if (entity is null) return NotFound();
        var dict = ToDict(def, entity);
        // Customer form carries a required Payment Type — stored alongside in
        // OM_CUST_PAYMENT_TERM, not on OM_CUSTOMER itself. Surface the current
        // value so the form re-populates on edit.
        if (string.Equals(key, "customer", StringComparison.OrdinalIgnoreCase))
        {
            var cpt = await _db.OmCustPaymentTerms
                .Where(x => x.CptCustCode == id)
                .OrderByDescending(x => x.CptSysId)
                .FirstOrDefaultAsync();
            dict["custPayType"] = cpt?.CptTermCode;
        }
        return Ok(dict);
    }

    // ── Create ──────────────────────────────────────────────────────────
    [HttpPost("{key}")]
    public async Task<IActionResult> Create(string key, [FromBody] Dictionary<string, JsonElement> body)
    {
        if (!MasterRegistry.TryGet(key, out var def)) return NotFound($"Unknown master '{key}'.");

        // TRG_ITEM_CODE_SPACE_CHECK — OM_ITEM.ITEM_CODE must not contain ANY
        // whitespace (leading, trailing, or internal). Checked on the raw incoming
        // value, before Trim() would silently strip edges, so users are told to
        // fix it rather than silently getting a different code.
        if (string.Equals(key, "item", StringComparison.OrdinalIgnoreCase))
        {
            var rawCode = ReadValue(body, "ItemCode") as string;
            if (!string.IsNullOrEmpty(rawCode) && Regex.IsMatch(rawCode, @"\s"))
                return BadRequest("Space is not allowed for item code");
        }

        // Every part of the key must be supplied on create — except a generated key,
        // which the server assigns (MAX+1) below.
        var keyValues = new List<string?>();
        foreach (var kp in def.KeyProps)
        {
            if (kp == def.GeneratedKeyProp) { keyValues.Add(null); continue; }
            var v = ReadValue(body, kp) as string;
            if (string.IsNullOrWhiteSpace(v)) return BadRequest($"{Label(kp)} is required.");
            keyValues.Add(v.Trim());
        }

        // Uniqueness check only when the full key is client-supplied (a generated key is
        // unique by construction). Null-check a fetched key rather than AnyAsync (Oracle
        // renders a bare FALSE → ORA-00904).
        if (def.GeneratedKeyProp is null && await FindAsync(def, JoinKey(keyValues!)) is not null)
            return Conflict($"A record with key '{JoinKey(keyValues!)}' already exists.");

        var entity = Activator.CreateInstance(def.EntityType)!;
        for (var i = 0; i < def.KeyProps.Count; i++)
        {
            var kp = Prop(def, def.KeyProps[i]);
            var val = def.KeyProps[i] == def.GeneratedKeyProp
                ? NextId(def, def.KeyProps[i])
                : Convert.ChangeType(keyValues[i]!, Underlying(kp));
            kp.SetValue(entity, val);
        }
        ApplyEditableFields(def, entity, body);
        ApplyDefaults(def, entity);
        StampAudit(def, entity, isNew: true);

        _db.Add(entity);
        var addErr = await SaveAsync(def);
        if (addErr != null) return BadRequest(addErr);

        if (string.Equals(key, "customer", StringComparison.OrdinalIgnoreCase))
        {
            var sideErr = await UpsertCustomerPayTypeAsync(entity, body, isNew: true);
            if (sideErr != null) return BadRequest(sideErr);
        }

        var outDict = ToDict(def, entity);
        if (string.Equals(key, "customer", StringComparison.OrdinalIgnoreCase))
            outDict["custPayType"] = ReadValue(body, "CustPayType") as string;
        return Ok(outDict);
    }

    // ── Update ──────────────────────────────────────────────────────────
    [HttpPut("{key}/{id}")]
    public async Task<IActionResult> Update(string key, string id, [FromBody] Dictionary<string, JsonElement> body)
    {
        if (!MasterRegistry.TryGet(key, out var def)) return NotFound($"Unknown master '{key}'.");

        var entity = await FindAsync(def, id);
        if (entity is null) return NotFound();

        ApplyEditableFields(def, entity, body);
        ApplyDefaults(def, entity);
        StampAudit(def, entity, isNew: false);

        var updErr = await SaveAsync(def);
        if (updErr != null) return BadRequest(updErr);

        if (string.Equals(key, "customer", StringComparison.OrdinalIgnoreCase))
        {
            var sideErr = await UpsertCustomerPayTypeAsync(entity, body, isNew: false);
            if (sideErr != null) return BadRequest(sideErr);
        }

        var outDict = ToDict(def, entity);
        if (string.Equals(key, "customer", StringComparison.OrdinalIgnoreCase))
            outDict["custPayType"] = ReadValue(body, "CustPayType") as string;
        return Ok(outDict);
    }

    /// <summary>
    /// Writes the "Payment Type" chosen on the customer form into OM_CUST_PAYMENT_TERM.
    /// Legacy table needs one row per customer — this upserts the latest row for the
    /// customer, or inserts a new one if none exists.
    /// </summary>
    private async Task<SaveError?> UpsertCustomerPayTypeAsync(object entity, Dictionary<string, JsonElement> body, bool isNew)
    {
        var payType = (ReadValue(body, "CustPayType") as string)?.Trim();
        if (string.IsNullOrWhiteSpace(payType))
            return null;

        var custCode = (entity.GetType().GetProperty(nameof(OmCustomer.CustCode))!.GetValue(entity) as string)?.Trim() ?? string.Empty;
        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId;
        var now = DateTime.Now;

        var existing = await _db.OmCustPaymentTerms
            .Where(x => x.CptCustCode == custCode)
            .OrderByDescending(x => x.CptSysId)
            .FirstOrDefaultAsync();

        if (existing is null)
        {
            var nextId = (await _db.OmCustPaymentTerms.MaxAsync(x => (long?)x.CptSysId) ?? 0) + 1;
            _db.OmCustPaymentTerms.Add(new OmCustPaymentTerm
            {
                CptSysId = nextId,
                CptCustCode = custCode,
                CptTermCode = payType,
                CptFrzFlag = "N",
                CptCrUid = uid,
                CptCrDt = now,
            });
        }
        else
        {
            existing.CptTermCode = payType;
            existing.CptUpdUid = uid;
            existing.CptUpdDt = now;
        }

        try { await _db.SaveChangesAsync(); return null; }
        catch (DbUpdateException ex)
        {
            return new SaveError { Field = "custPayType", Message = ex.GetBaseException().Message };
        }
    }

    // ── Delete ──────────────────────────────────────────────────────────
    /// <summary>
    /// Physically removes the row. Rows referenced elsewhere are rejected by Oracle
    /// (ORA-02292), which SaveAsync turns into a readable message — the database is
    /// the only thing standing between a delete here and orphaned references.
    ///
    /// The freeze flag remains editable on the form for records that should be
    /// retired rather than removed.
    /// </summary>
    [HttpDelete("{key}/{id}")]
    public async Task<IActionResult> Delete(string key, string id)
    {
        if (!MasterRegistry.TryGet(key, out var def)) return NotFound($"Unknown master '{key}'.");

        var entity = await FindAsync(def, id);
        if (entity is null) return NotFound();

        _db.Remove(entity);

        var delErr = await SaveAsync(def);
        if (delErr != null) return BadRequest(delErr);
        return NoContent();
    }

    /// <summary>A save failure the client can attach to a specific form field.</summary>
    public sealed class SaveError
    {
        /// <summary>camelCase field name, when the error can be traced to one.</summary>
        public string? Field { get; init; }
        public string Message { get; init; } = string.Empty;
    }

    /// <summary>
    /// Saves, translating Oracle constraint errors into a message the client can show
    /// against the offending field. Without this the client sees a raw
    /// ORA-12899/ORA-01400 and can't tell which field is at fault.
    /// Returns null on success.
    /// </summary>
    private async Task<SaveError?> SaveAsync(MasterDef def)
    {
        try
        {
            await _db.SaveChangesAsync();
            return null;
        }
        catch (DbUpdateException ex)
        {
            var msg = ex.GetBaseException().Message;

            // Oracle names the column as "SCHEMA"."TABLE"."COLUMN" — the LAST quoted
            // segment is the column, so anchor on all three rather than matching the
            // first one (which is the table, not the field).
            const string Qualified = "\"[^\"]+\"\\.\"[^\"]+\"\\.\"([^\"]+)\"";

            // ORA-12899: value too large for column "S"."T"."C" (actual: 4, maximum: 3)
            var tooLong = Regex.Match(msg, $"ORA-12899.*?{Qualified}.*?actual: (\\d+), maximum: (\\d+)");
            if (tooLong.Success)
            {
                var (field, label) = Describe(def, tooLong.Groups[1].Value);
                return new SaveError
                {
                    Field = field,
                    Message = $"{label} is too long — {tooLong.Groups[2].Value} characters given, maximum {tooLong.Groups[3].Value}.",
                };
            }

            // ORA-01400: cannot insert NULL into ("S"."T"."C")
            var notNull = Regex.Match(msg, $"ORA-01400.*?{Qualified}");
            if (notNull.Success)
            {
                var (field, label) = Describe(def, notNull.Groups[1].Value);
                return new SaveError { Field = field, Message = $"{label} is required." };
            }

            // ORA-00001: unique/primary key violated. This can come from the row being
            // written OR from a legacy trigger writing a second row behind it, so the
            // constraint name is the only clue to which.
            var dup = Regex.Match(msg, @"ORA-00001:[^(]*\(([^)]*)\)");
            if (dup.Success)
            {
                var trigger = Regex.Match(msg, @"ORA-04088: error during execution of trigger '([^']+)'");
                return new SaveError
                {
                    Message = trigger.Success
                        ? $"That record already exists — trigger {trigger.Groups[1].Value} tried to re-create it (constraint {dup.Groups[1].Value})."
                        : $"That record already exists (constraint {dup.Groups[1].Value}).",
                };
            }

            // Foreign-key violations. Oracle names the constraint —
            // ORA-02291: integrity constraint (OWNER.FK_NAME) violated — and without
            // it the message can't tell you WHICH reference is wrong.
            var fk = Regex.Match(msg, @"ORA-0229[12]:[^(]*\(([^)]*)\)");
            var name = fk.Success ? fk.Groups[1].Value : null;
            if (msg.Contains("ORA-02291"))
                return new SaveError
                {
                    Message = name is null
                        ? "A referenced record does not exist."
                        : $"A referenced record does not exist (constraint {name}).",
                };
            if (msg.Contains("ORA-02292"))
                return new SaveError
                {
                    Message = name is null
                        ? "This record is still referenced elsewhere."
                        : $"This record is still referenced elsewhere (constraint {name}).",
                };

            throw;
        }
    }

    /// <summary>
    /// Map an Oracle column back to the master's camelCase field name and a readable
    /// label, so the client can highlight the right input. Falls back to the raw
    /// column when the column isn't one this master exposes.
    /// </summary>
    private (string? Field, string Label) Describe(MasterDef def, string column)
    {
        var entity = _db.Model.FindEntityType(def.EntityType);
        foreach (var f in def.Fields)
        {
            var prop = entity?.FindProperty(f.Prop);
            var col = prop?.GetColumnName();
            if (string.Equals(col, column, StringComparison.OrdinalIgnoreCase))
                return (Camel(f.Prop), Camel(f.Prop));
        }
        return (null, column);
    }

    // ───────────────────────── helpers ─────────────────────────

    // Read only the ListProps (+ key/freeze/display) columns straight from the table,
    // so wide/large columns are never fetched for the list. Column and table names come
    // from the EF model (not user input), so the SELECT is safe to build by string.
    private List<Dictionary<string, object?>> LoadListProjected(MasterDef def)
    {
        var et = _db.Model.FindEntityType(def.EntityType)
                 ?? throw new InvalidOperationException($"No EF mapping for {def.EntityType.Name}.");
        var table = et.GetTableName()!;
        var schema = et.GetSchema();
        var storeObj = Microsoft.EntityFrameworkCore.Metadata.StoreObjectIdentifier.Table(table, schema);

        // Props to fetch: the grid columns plus key, freeze and display.
        var props = new List<string>();
        void Add(string p) { if (!props.Contains(p)) props.Add(p); }
        foreach (var p in def.ListProps!) Add(p);
        foreach (var kp in def.KeyProps) Add(kp);
        if (def.FreezeProp != null) Add(def.FreezeProp);
        Add(def.DisplayProp);

        var cols = props.Select(p =>
        {
            var col = et.FindProperty(p)!.GetColumnName(storeObj)!;
            var field = def.Fields.FirstOrDefault(f => f.Prop == p);
            return (prop: p, col, field);
        }).ToList();

        var qualified = string.IsNullOrEmpty(schema) ? table : $"{schema}.{table}";
        var sql = $"SELECT {string.Join(", ", cols.Select(c => c.col))} FROM {qualified}";

        var conn = _db.Database.GetDbConnection();
        var weOpened = conn.State != System.Data.ConnectionState.Open;
        if (weOpened) conn.Open();
        try
        {
            using var cmd = conn.CreateCommand();
            cmd.CommandText = sql;
            using var reader = cmd.ExecuteReader();
            var rows = new List<Dictionary<string, object?>>();
            while (reader.Read())
            {
                var dict = new Dictionary<string, object?>();
                for (var i = 0; i < cols.Count; i++)
                {
                    var (prop, _, field) = cols[i];
                    var raw = reader.IsDBNull(i) ? null : reader.GetValue(i);
                    dict[Camel(prop)] =
                        field?.IsYnFlag == true ? IsY(raw as string)
                        : field?.IsDate == true ? (raw is DateTime d ? d.ToString("yyyy-MM-dd") : null)
                        : raw;
                }
                rows.Add(dict);
            }
            return rows;
        }
        finally { if (weOpened) conn.Close(); }
    }

    // One page of a projected master, with optional search — all done in Oracle so
    // only the list columns for one page ever come back. No COUNT(*): we fetch one
    // extra row and report `hasMore` from it, avoiding a full scan on every request.
    // Search matches each string column individually (index-friendly: a function-based
    // index on UPPER(col) can serve it), never a concatenation of all columns.
    private (List<Dictionary<string, object?>> rows, bool hasMore) LoadListPage(MasterDef def, string search, int offset, int limit)
    {
        var et = _db.Model.FindEntityType(def.EntityType)!;
        var table = et.GetTableName()!;
        var schema = et.GetSchema();
        var storeObj = Microsoft.EntityFrameworkCore.Metadata.StoreObjectIdentifier.Table(table, schema);

        var props = new List<string>();
        void Add(string p) { if (!props.Contains(p)) props.Add(p); }
        foreach (var p in def.ListProps!) Add(p);
        foreach (var kp in def.KeyProps) Add(kp);
        if (def.FreezeProp != null) Add(def.FreezeProp);
        Add(def.DisplayProp);

        var cols = props.Select(p =>
        {
            var efp = et.FindProperty(p)!;
            return (prop: p, col: efp.GetColumnName(storeObj)!, isString: efp.ClrType == typeof(string),
                    field: def.Fields.FirstOrDefault(f => f.Prop == p));
        }).ToList();

        var qualified = string.IsNullOrEmpty(schema) ? table : $"{schema}.{table}";
        var displayCol = cols.First(c => c.prop == def.DisplayProp).col;

        var searchCols = search.Length > 0 ? cols.Where(c => c.isString).ToList() : new();
        var where = searchCols.Count > 0
            ? " WHERE (" + string.Join(" OR ", searchCols.Select((c, i) => $"UPPER({c.col}) LIKE :q{i}")) + ")"
            : "";

        // Fetch one more than asked; if it comes back there is a next page.
        var selectSql = $"SELECT {string.Join(", ", cols.Select(c => c.col))} FROM {qualified}{where} " +
                        $"ORDER BY {displayCol} OFFSET {offset} ROWS FETCH NEXT {limit + 1} ROWS ONLY";

        var conn = _db.Database.GetDbConnection();
        var weOpened = conn.State != System.Data.ConnectionState.Open;
        if (weOpened) conn.Open();
        try
        {
            using var cmd = conn.CreateCommand();
            cmd.CommandText = selectSql;
            for (var i = 0; i < searchCols.Count; i++)
            {
                var p = cmd.CreateParameter();
                p.ParameterName = $"q{i}";
                p.Value = $"%{search.ToUpperInvariant()}%";
                cmd.Parameters.Add(p);
            }

            var rows = new List<Dictionary<string, object?>>();
            using var reader = cmd.ExecuteReader();
            while (reader.Read())
            {
                var dict = new Dictionary<string, object?>();
                for (var i = 0; i < cols.Count; i++)
                {
                    var (prop, _, _, field) = cols[i];
                    var raw = reader.IsDBNull(i) ? null : reader.GetValue(i);
                    dict[Camel(prop)] =
                        field?.IsYnFlag == true ? IsY(raw as string)
                        : field?.IsDate == true ? (raw is DateTime d ? d.ToString("yyyy-MM-dd") : null)
                        : raw;
                }
                rows.Add(dict);
            }

            var hasMore = rows.Count > limit;
            if (hasMore) rows.RemoveAt(rows.Count - 1);
            return (rows, hasMore);
        }
        finally { if (weOpened) conn.Close(); }
    }

    // Next surrogate id for a generated key: MAX(col)+1, converted to the key's CLR
    // type. Fine for low-concurrency child grids (barcodes); a sequence would be
    // stronger under heavy concurrent inserts.
    private object NextId(MasterDef def, string prop)
    {
        var et = _db.Model.FindEntityType(def.EntityType)!;
        var storeObj = Microsoft.EntityFrameworkCore.Metadata.StoreObjectIdentifier
            .Table(et.GetTableName()!, et.GetSchema());
        var col = et.FindProperty(prop)!.GetColumnName(storeObj)!;
        var qualified = string.IsNullOrEmpty(et.GetSchema()) ? et.GetTableName() : $"{et.GetSchema()}.{et.GetTableName()}";

        var conn = _db.Database.GetDbConnection();
        var weOpened = conn.State != System.Data.ConnectionState.Open;
        if (weOpened) conn.Open();
        try
        {
            using var cmd = conn.CreateCommand();
            cmd.CommandText = $"SELECT NVL(MAX({col}),0)+1 FROM {qualified}";
            var next = Convert.ToInt64(cmd.ExecuteScalar());
            return Convert.ChangeType(next, Underlying(Prop(def, prop)));
        }
        finally { if (weOpened) conn.Close(); }
    }

    private List<object> LoadAll(Type entityType)
    {
        // DbContext.Set<TEntity>() is generic-only; reach it via reflection. Enumerating the
        // non-generic IQueryable runs a plain "SELECT *" and returns the entities as objects,
        // so no reflection ever leaks into the EF expression tree.
        var setMethod = typeof(Microsoft.EntityFrameworkCore.DbContext)
            .GetMethods()
            .First(m => m.Name == "Set" && m.IsGenericMethodDefinition && m.GetParameters().Length == 0)
            .MakeGenericMethod(entityType);
        var set = (IQueryable)setMethod.Invoke(_db, null)!;
        // Read-only list: skip EF change-tracking so 700 wide rows aren't tracked.
        _db.ChangeTracker.QueryTrackingBehavior = Microsoft.EntityFrameworkCore.QueryTrackingBehavior.NoTracking;
        var list = new List<object>();
        foreach (var e in set) list.Add(e);
        return list;
    }

    /// <summary>
    /// Look a row up by its URL id. For a composite key the parts arrive joined by
    /// '~' in the order <see cref="MasterDef.KeyProps"/> declares them, which must
    /// match the order of the entity's HasKey(...) — that is the order EF expects.
    /// </summary>
    private async Task<object?> FindAsync(MasterDef def, string id)
    {
        var parts = SplitKey(id);
        if (parts.Length != def.KeyProps.Count) return null;

        var typed = new object[parts.Length];
        for (var i = 0; i < parts.Length; i++)
        {
            var kp = Prop(def, def.KeyProps[i]);
            typed[i] = Convert.ChangeType(parts[i], Underlying(kp));
        }
        return await _db.FindAsync(def.EntityType, typed);
    }

    // '~' separates composite key parts in a URL. Legacy codes are alphanumeric, so
    // it cannot collide with a real value.
    private const char KeySep = '~';
    private static string JoinKey(IEnumerable<string> parts) => string.Join(KeySep, parts);
    private static string[] SplitKey(string id) => id.Split(KeySep);

    /// <summary>Copy the request's editable, non-key fields onto the entity.</summary>
    private static void ApplyEditableFields(MasterDef def, object entity, Dictionary<string, JsonElement> body)
    {
        foreach (var field in def.Fields)
        {
            if (!field.Editable || def.KeyProps.Contains(field.Prop)) continue;
            if (!TryGetJson(body, field.Prop, out var json)) continue;   // absent → leave as-is

            var pi = def.EntityType.GetProperty(field.Prop)!;
            pi.SetValue(entity, ConvertJson(json, field, pi));
        }
    }

    /// <summary>
    /// Fill any field declaring <see cref="MasterField.DefaultFromProp"/> that the user
    /// left blank, copying from its source field. Truncated to the column's own width,
    /// since the source is often the longer of the two (COMP_SHORT_NAME → COMP_HEADER).
    /// Runs after ApplyEditableFields so it sees the values just written.
    /// </summary>
    private void ApplyDefaults(MasterDef def, object entity)
    {
        var entityType = _db.Model.FindEntityType(def.EntityType);

        foreach (var field in def.Fields)
        {
            if (field.DefaultFromProp is null && field.DefaultValue is null) continue;

            var pi = def.EntityType.GetProperty(field.Prop);
            if (pi is null) continue;
            if (!string.IsNullOrWhiteSpace(pi.GetValue(entity) as string)) continue;   // user supplied one

            // A fixed house default, or a copy of a sibling column.
            var source = field.DefaultFromProp is null ? null : def.EntityType.GetProperty(field.DefaultFromProp);
            var value = field.DefaultFromProp is null
                ? field.DefaultValue
                : source?.GetValue(entity) as string;
            if (string.IsNullOrWhiteSpace(value)) continue;

            var max = entityType?.FindProperty(field.Prop)?.GetMaxLength();
            if (max is > 0 && value.Length > max) value = value[..max.Value];
            pi.SetValue(entity, value);
        }
    }

    private void StampAudit(MasterDef def, object entity, bool isNew)
    {
        // Legacy audit columns are frequently NOT NULL (FM_DIVISION.DIVN_CR_UID,
        // FM_DEPARTMENT.DEPT_CR_UID), and Oracle stores '' as NULL — so fall back to
        // a sentinel rather than letting a missing user id become ORA-01400.
        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId;
        var now = DateTime.Now;   // legacy tables track SYSDATE (local)
        if (isNew)
        {
            SetIf(def.EntityType, entity, def.CreatedByProp, uid);
            SetIf(def.EntityType, entity, def.CreatedAtProp, now);
        }
        SetIf(def.EntityType, entity, def.UpdatedByProp, uid);
        SetIf(def.EntityType, entity, def.UpdatedAtProp, now);
    }

    private static void SetIf(Type type, object entity, string? prop, object? value)
    {
        if (string.IsNullOrEmpty(prop)) return;
        var pi = type.GetProperty(prop);
        if (pi is null) return;
        pi.SetValue(entity, value is DateTime && Underlying(pi) == typeof(DateTime) ? value : Coerce(value, pi));
    }

    private static object? Coerce(object? value, PropertyInfo pi)
    {
        if (value is null) return null;
        var t = Underlying(pi);
        return t.IsInstanceOfType(value) ? value : Convert.ChangeType(value, t);
    }

    /// <summary>Serialise an entity to a camelCase dict, mapping 'Y'/'N' flag columns to bools.</summary>
    // List projection: only the props the grid shows (def.ListProps), keeping the key
    // and freeze column so rows stay addressable/statused. Falls back to the full dict
    // when a master hasn't opted into a trimmed list.
    private static Dictionary<string, object?> ToListDict(MasterDef def, object entity)
    {
        if (def.ListProps is null) return ToDict(def, entity);

        var wanted = new HashSet<string>(def.ListProps, StringComparer.Ordinal);
        foreach (var kp in def.KeyProps) wanted.Add(kp);
        if (def.FreezeProp != null) wanted.Add(def.FreezeProp);

        var dict = new Dictionary<string, object?>();
        foreach (var field in def.Fields)
        {
            if (!wanted.Contains(field.Prop)) continue;
            var raw = def.EntityType.GetProperty(field.Prop)!.GetValue(entity);
            dict[Camel(field.Prop)] =
                field.IsYnFlag ? IsY(raw as string)
                : field.IsDate ? (raw is DateTime d ? d.ToString("yyyy-MM-dd") : null)
                : raw;
        }
        return dict;
    }

    private static Dictionary<string, object?> ToDict(MasterDef def, object entity)
    {
        var dict = new Dictionary<string, object?>();
        foreach (var field in def.Fields)
        {
            var raw = def.EntityType.GetProperty(field.Prop)!.GetValue(entity);
            dict[Camel(field.Prop)] =
                field.IsYnFlag ? IsY(raw as string)
                : field.IsDate ? (raw is DateTime d ? d.ToString("yyyy-MM-dd") : null)
                : raw;
        }
        return dict;
    }

    private static object? ConvertJson(JsonElement json, MasterField field, PropertyInfo pi)
    {
        if (json.ValueKind == JsonValueKind.Null) return field.IsYnFlag ? "N" : null;

        if (field.IsYnFlag)
        {
            var on = json.ValueKind == JsonValueKind.True
                     || (json.ValueKind == JsonValueKind.String && IsY(json.GetString()));
            return on ? "Y" : "N";
        }

        if (field.IsDate)
        {
            // The client sends 'yyyy-MM-dd'; an empty string means "no date".
            var raw = json.ValueKind == JsonValueKind.String ? json.GetString() : json.ToString();
            if (string.IsNullOrWhiteSpace(raw)) return null;
            return DateTime.TryParse(raw, out var dt) ? dt : null;
        }

        if (field.IsNumeric)
        {
            var t = Underlying(pi);
            var num = json.ValueKind == JsonValueKind.Number ? json.GetDecimal()
                    : decimal.TryParse(json.GetString(), out var d) ? d : 0m;
            return Convert.ChangeType(num, t);
        }

        return json.ValueKind == JsonValueKind.String ? json.GetString() : json.ToString();
    }

    /// <summary>Read a scalar value from the request for a given field (string form).</summary>
    private static object? ReadValue(Dictionary<string, JsonElement> body, string prop) =>
        TryGetJson(body, prop, out var json) && json.ValueKind == JsonValueKind.String
            ? json.GetString()
            : TryGetJson(body, prop, out var j2) ? j2.ToString() : null;

    private static bool TryGetJson(Dictionary<string, JsonElement> body, string prop, out JsonElement json)
    {
        // Accept either the camelCase wire name or the raw CLR prop name.
        foreach (var kv in body)
        {
            if (string.Equals(kv.Key, Camel(prop), StringComparison.OrdinalIgnoreCase)
                || string.Equals(kv.Key, prop, StringComparison.OrdinalIgnoreCase))
            {
                json = kv.Value;
                return true;
            }
        }
        json = default;
        return false;
    }

    private static PropertyInfo Prop(MasterDef def, string name) => def.EntityType.GetProperty(name)!;
    private static Type Underlying(PropertyInfo pi) => Nullable.GetUnderlyingType(pi.PropertyType) ?? pi.PropertyType;
    private static bool IsY(string? flag) => string.Equals(flag?.Trim(), "Y", StringComparison.OrdinalIgnoreCase);
    private static string Camel(string s) => string.IsNullOrEmpty(s) ? s : char.ToLowerInvariant(s[0]) + s[1..];
    private static string Label(string prop) => Camel(prop);
}
