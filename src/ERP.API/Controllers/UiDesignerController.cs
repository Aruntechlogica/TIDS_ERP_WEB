using System.Globalization;
using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Dapper;
using ERP.API.Metadata;
using ERP.Application.Common.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ERP.API.Controllers;

/// <summary>
/// The Screen Designer's API (docs/METADATA_UI_PLAN.md, Phase 2) — SuperAdmin only. Edits the
/// DRAFT rows in the UI_* authoring tables; nothing here changes what users see until the
/// screen is published through <see cref="UiController"/>.
///
/// Writes go through one generic upsert/delete over an allowlist of UI_* tables. Table and
/// column names come from that allowlist and the data dictionary, never from the request; the
/// tables' own CHECK / FOREIGN KEY / IS JSON constraints are the validation, and their errors
/// come back as readable messages.
/// </summary>
[ApiController]
[Route("api/ui/designer")]
[Authorize(Policy = "SuperAdmin")]
public sealed partial class UiDesignerController : ControllerBase
{
    private readonly ISqlQuery _sql;
    private readonly ERP.Persistence.ERPDbContext _db;
    private readonly MetadataStore _store;

    private readonly UiTableDictionary _dictionary;

    public UiDesignerController(ISqlQuery sql, ERP.Persistence.ERPDbContext db, MetadataStore store, UiTableDictionary dictionary)
    {
        _sql = sql;
        _db = db;
        _store = store;
        _dictionary = dictionary;
    }

    /// <summary>Editable UI_* tables and their key columns (UI_OVERRIDE's key comes from its sequence).</summary>
    private static readonly IReadOnlyDictionary<string, string[]> Tables = new Dictionary<string, string[]>(StringComparer.Ordinal)
    {
        ["UI_SCREEN"] = ["SCR_ID"],
        ["UI_SOURCE"] = ["SRC_SCR_ID", "SRC_ID"],
        ["UI_SECTION"] = ["SEC_SCR_ID", "SEC_ID"],
        ["UI_FIELD"] = ["FLD_SCR_ID", "FLD_SRC", "FLD_ID"],
        ["UI_ACTION"] = ["ACT_SCR_ID", "ACT_ID"],
        ["UI_LOOKUP"] = ["LKP_ID"],
        ["UI_MENU_SCREEN"] = ["MS_MENU_ID"],
        ["UI_OVERRIDE"] = ["OVR_SYS_ID"],
        ["UI_THEME"] = ["THM_COMP_CODE"],
    };

    private static Dictionary<string, Dictionary<string, string>>? _columns;   // table → column → data type

    [GeneratedRegex("^[a-z][a-z0-9_]*$")]
    private static partial Regex ScreenIdRx();

    [GeneratedRegex("^[A-Z][A-Z0-9_$#]{0,127}$")]
    private static partial Regex IdentRx();

    // ── Read ────────────────────────────────────────────────────────────────

    /// <summary>
    /// Everything the designer shows for one screen: its draft rows, the table's columns, what's live.
    ///
    /// All eight UI_* reads travel as one statement (JSON_OBJECT(*) per row, tagged by table) because
    /// the database is ~85 ms away: eight round trips made opening a screen feel slow. The columns come
    /// from the cached data dictionary (<see cref="UiTableDictionary"/>), so a screen opens in one trip.
    /// </summary>
    [HttpGet("screens/{scrId}")]
    public async Task<IActionResult> Draft(string scrId, CancellationToken ct)
    {
        var parts = (await _sql.QueryAsync<(string Kind, string Doc)>(DraftSql, new { id = scrId }, ct))
            .GroupBy(r => r.Kind, StringComparer.Ordinal)
            .ToDictionary(g => g.Key, g => g.Select(r => Flatten(JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(r.Doc)!)).ToList(), StringComparer.Ordinal);

        List<Dictionary<string, object?>> Part(string kind) => parts.GetValueOrDefault(kind) ?? [];
        var screen = Part("screen").FirstOrDefault();
        if (screen is null) return NotFound($"Screen '{scrId}' does not exist.");
        var sources = Part("source");
        var tables = sources.Select(s => s.GetValueOrDefault("SRC_TABLE")?.ToString()).Where(t => t is not null).Distinct().ToList();
        return Ok(new
        {
            screen,
            sources,
            sections = Part("section"),
            fields = Part("field"),
            actions = Part("action"),
            overrides = Part("override"),
            menus = Part("menu"),
            lookups = Part("lookup"),
            columns = tables.Count == 0 ? [] : (await _dictionary.FactsAsync(_sql, tables!, ct))
                .SelectMany(t => t.Value.Columns.Select(c => new ColumnFact(
                    t.Key, c.Key, c.Value.DataType, c.Value.Length, c.Value.Nullable ? "Y" : "N"))).ToList(),
            published = Part("published").FirstOrDefault(),
        });
    }

    /// <summary>
    /// One row as the designer expects it. Oracle renders a column it knows is JSON (an IS JSON check
    /// constraint) as nested JSON inside JSON_OBJECT(*), but the designer edits those columns as text —
    /// so they go back to being their JSON text, and everything else to a plain .NET value.
    /// </summary>
    private static Dictionary<string, object?> Flatten(Dictionary<string, JsonElement> row) =>
        row.ToDictionary(kv => kv.Key, kv => (object?)(kv.Value.ValueKind switch
        {
            JsonValueKind.Object or JsonValueKind.Array => kv.Value.GetRawText(),
            JsonValueKind.String => kv.Value.GetString(),
            JsonValueKind.Number => kv.Value.GetDecimal(),
            JsonValueKind.True => true,
            JsonValueKind.False => false,
            _ => null,
        }), StringComparer.Ordinal);

    /// <summary>
    /// Every draft row of one screen, in one statement. KIND tags the list each row belongs to and
    /// O1..O4 carry that list's own ORDER BY (group, then a text key, a number and a last text key).
    /// </summary>
    private const string DraftSql = """
        SELECT * FROM (
          SELECT 'screen' AS KIND, JSON_OBJECT(*) AS DOC, 0 AS O1, ' ' AS O2, 0 AS O3, ' ' AS O4 FROM UI_SCREEN WHERE SCR_ID = :id
          UNION ALL
          SELECT 'source', JSON_OBJECT(*), 1, ' ', SRC_SEQ, SRC_ID FROM UI_SOURCE WHERE SRC_SCR_ID = :id
          UNION ALL
          SELECT 'section', JSON_OBJECT(*), 2, ' ', SEC_SEQ, SEC_ID FROM UI_SECTION WHERE SEC_SCR_ID = :id
          UNION ALL
          SELECT 'field', JSON_OBJECT(*), 3, FLD_SRC, FLD_SEQ, FLD_ID FROM UI_FIELD WHERE FLD_SCR_ID = :id
          UNION ALL
          SELECT 'action', JSON_OBJECT(*), 4, ' ', ACT_SEQ, ACT_ID FROM UI_ACTION WHERE ACT_SCR_ID = :id
          UNION ALL
          SELECT 'override', JSON_OBJECT(*), 5, ' ', OVR_SYS_ID, ' ' FROM UI_OVERRIDE WHERE OVR_SCR_ID = :id
          UNION ALL
          SELECT 'menu', JSON_OBJECT(ms.*, 'MENU_SCR_NAME' VALUE m.MENU_SCR_NAME), 6, ' ', 0, ms.MS_MENU_ID
            FROM UI_MENU_SCREEN ms LEFT JOIN ADM_MENU m ON m.MENU_ID = ms.MS_MENU_ID WHERE ms.MS_SCR_ID = :id
          UNION ALL
          SELECT 'lookup', JSON_OBJECT(*), 7, ' ', 0, LKP_ID FROM UI_LOOKUP
          UNION ALL
          SELECT 'published', JSON_OBJECT('PUB_VERSION' VALUE PUB_VERSION, 'PUB_NOTE' VALUE PUB_NOTE, 'PUB_CR_UID' VALUE PUB_CR_UID,
                                          'PUB_AT' VALUE NVL(PUB_UPD_DT, PUB_CR_DT)), 8, ' ', 0, ' '
            FROM UI_PUBLISHED WHERE PUB_SCR_ID = :id AND PUB_ACTIVE = 'Y'
        ) ORDER BY O1, O2, O3, O4
        """;

    /// <summary>Tables and views a new screen can be generated from.</summary>
    [HttpGet("tables")]
    public async Task<IActionResult> TableList([FromQuery] string? q, CancellationToken ct) =>
        Ok(await Rows("""
            SELECT OBJECT_NAME AS NAME, OBJECT_TYPE AS KIND FROM USER_OBJECTS
             WHERE OBJECT_TYPE IN ('TABLE', 'VIEW') AND OBJECT_NAME NOT LIKE 'UI\_%' ESCAPE '\'
               AND OBJECT_NAME NOT LIKE 'BIN$%' AND OBJECT_NAME LIKE :q
             ORDER BY OBJECT_NAME FETCH FIRST 50 ROWS ONLY
            """, new { q = $"%{(q ?? "").Trim().ToUpperInvariant()}%" }, ct));

    /// <summary>ADM_MENU entries to link a screen to.</summary>
    [HttpGet("menus")]
    public async Task<IActionResult> MenuList([FromQuery] string? q, CancellationToken ct) =>
        Ok(await Rows("""
            SELECT m.MENU_ID, m.MENU_SCR_NAME, ms.MS_SCR_ID FROM ADM_MENU m
              LEFT JOIN UI_MENU_SCREEN ms ON ms.MS_MENU_ID = m.MENU_ID
             WHERE m.MENU_ACTION_TYPE = 'C' AND m.MENU_WEB_ACCES = 'Y'
               AND (UPPER(m.MENU_SCR_NAME) LIKE :q OR UPPER(m.MENU_ID) LIKE :q)
             ORDER BY m.MENU_SCR_NAME FETCH FIRST 30 ROWS ONLY
            """, new { q = $"%{(q ?? "").Trim().ToUpperInvariant()}%" }, ct));

    // ── Write ───────────────────────────────────────────────────────────────

    public sealed record RowRequest(Dictionary<string, JsonElement> Values);

    /// <summary>Insert or update one draft row (MERGE on the table's key). Audit columns are stamped here.</summary>
    [HttpPost("rows/{table}")]
    public async Task<IActionResult> Upsert(string table, [FromBody] RowRequest body, CancellationToken ct)
    {
        table = table.ToUpperInvariant();
        if (!Tables.TryGetValue(table, out var keys)) return BadRequest($"'{table}' is not a designer table.");
        var cols = await ColumnsOf(table, ct);
        var prefix = keys[0][..(keys[0].IndexOf('_') + 1)];   // SCR_, SRC_, FLD_ …
        var uid = Uid();

        var p = new DynamicParameters();
        var values = new Dictionary<string, string>(StringComparer.Ordinal);   // column → bind
        var i = 0;
        foreach (var (name, v) in body.Values)
        {
            var col = name.ToUpperInvariant();
            if (!cols.TryGetValue(col, out var type) || IsAudit(col)) return BadRequest($"{table} has no editable column {col}.");
            if (!TryValue(v, type, out var value)) return BadRequest($"{col}: '{v}' is not a valid {type}.");
            p.Add($"v{i}", value);
            values[col] = $":v{i++}";
        }

        var isSequenceKey = table == "UI_OVERRIDE";
        var keyBinds = keys.Where(values.ContainsKey).ToList();
        if (!isSequenceKey && keyBinds.Count != keys.Length) return BadRequest($"{table} needs {string.Join(", ", keys)}.");

        string sql;
        if (isSequenceKey && !values.ContainsKey("OVR_SYS_ID"))
        {
            // New override: the key comes from UI_OVERRIDE_SEQ (column default).
            values[$"{prefix}CR_UID"] = ":p_uid";
            sql = $"INSERT INTO {table} ({string.Join(", ", values.Keys)}) VALUES ({string.Join(", ", values.Values)})";
        }
        else
        {
            var on = string.Join(" AND ", keys.Select(k => $"t.{k} = {values[k]}"));
            var sets = values.Keys.Except(keys).Select(c => $"t.{c} = {values[c]}")
                .Append($"t.{prefix}UPD_UID = :p_uid").Append($"t.{prefix}UPD_DT = SYSDATE");
            var insCols = values.Keys.Append($"{prefix}CR_UID");
            var insVals = values.Values.Append(":p_uid");
            sql = $"""
                MERGE INTO {table} t USING DUAL ON ({on})
                 WHEN MATCHED THEN UPDATE SET {string.Join(", ", sets)}
                 WHEN NOT MATCHED THEN INSERT ({string.Join(", ", insCols)}) VALUES ({string.Join(", ", insVals)})
                """;
        }
        p.Add("p_uid", uid);
        return await Exec(sql, p, ct);
    }

    /// <summary>Delete one draft row by its key (query string: column=value). A screen's delete cascades.</summary>
    [HttpDelete("rows/{table}")]
    public async Task<IActionResult> Delete(string table, CancellationToken ct)
    {
        table = table.ToUpperInvariant();
        if (!Tables.TryGetValue(table, out var keys)) return BadRequest($"'{table}' is not a designer table.");
        var p = new DynamicParameters();
        var where = new List<string>();
        for (var i = 0; i < keys.Length; i++)
        {
            var raw = Request.Query[keys[i]].ToString();
            if (string.IsNullOrEmpty(raw)) return BadRequest($"{table} delete needs {string.Join(", ", keys)}.");
            where.Add($"{keys[i]} = :k{i}");
            p.Add($"k{i}", keys[i] == "OVR_SYS_ID" ? decimal.Parse(raw, CultureInfo.InvariantCulture) : raw);
        }
        if (table != "UI_SCREEN") return await Exec($"DELETE FROM {table} WHERE {string.Join(" AND ", where)}", p, ct);

        // Deleting a screen also takes it off the air: publish history has no foreign key to
        // the draft (it outlives edits), so deactivate it here and bump the version so every
        // node drops the screen. History rows stay for the audit trail.
        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        var result = await Exec($"DELETE FROM {table} WHERE {string.Join(" AND ", where)}", p, ct);
        if (result is not OkObjectResult) return result;
        var unpublished = await _sql.ExecuteAsync("""
            UPDATE UI_PUBLISHED SET PUB_ACTIVE = 'N', PUB_UPD_UID = :p_uid, PUB_UPD_DT = SYSDATE
             WHERE PUB_SCR_ID = :k0 AND PUB_ACTIVE = 'Y'
            """, new { k0 = Request.Query["SCR_ID"].ToString(), p_uid = Uid() }, ct);
        if (unpublished > 0)
            await _sql.ExecuteAsync("UPDATE UI_META_VERSION SET MV_VERSION = MV_VERSION + 1, MV_UPD_DT = SYSDATE WHERE MV_ID = 1", ct: ct);
        await tx.CommitAsync(ct);
        if (unpublished > 0)
        {
            try { await _store.RefreshAsync(force: false, CancellationToken.None); } catch { /* the poller catches up */ }
        }
        return result;
    }

    public sealed record GenerateRequest(string Table, string ScreenId, string? Title, string? MenuId);

    /// <summary>
    /// A working draft screen from a table's data dictionary: PK → key fields (editable on create
    /// only), NOT NULL → required, a CHECK of 'Y'/'N' → toggle, DATE → date, long text → textarea,
    /// FOREIGN KEY → a lookup on the referenced table, *_CR_UID/_CR_DT/_UPD_UID/_UPD_DT → stamped
    /// audit columns (not fields). Labels are guessed from column names; refine them, then publish.
    /// </summary>
    [HttpPost("generate")]
    public async Task<IActionResult> Generate([FromBody] GenerateRequest req, CancellationToken ct)
    {
        var table = (req.Table ?? "").Trim().ToUpperInvariant();
        var scr = (req.ScreenId ?? "").Trim();
        if (!IdentRx().IsMatch(table)) return BadRequest("Pick a table.");
        if (!ScreenIdRx().IsMatch(scr) || scr.Length > 40) return BadRequest("Screen id: lower-case letters, digits and _ (e.g. bank_branch).");
        if (await _sql.ExecuteScalarAsync<decimal>("SELECT COUNT(*) FROM UI_SCREEN WHERE SCR_ID = :scr", new { scr }, ct) > 0)
            return Conflict($"Screen '{scr}' already exists.");

        var cols = (await _sql.QueryAsync<GenColumn>("""
            SELECT COLUMN_NAME AS Name, DATA_TYPE AS DataType, CHAR_LENGTH AS CharLength, NULLABLE AS NullableYn,
                   DEFAULT_LENGTH AS DefaultLength
              FROM USER_TAB_COLUMNS WHERE TABLE_NAME = :tbl ORDER BY COLUMN_ID
            """, new { tbl = table }, ct)).ToList();
        if (cols.Count == 0) return NotFound($"{table} does not exist in this schema.");

        var pk = (await _sql.QueryAsync<string>("""
            SELECT cc.COLUMN_NAME FROM USER_CONSTRAINTS c JOIN USER_CONS_COLUMNS cc ON cc.CONSTRAINT_NAME = c.CONSTRAINT_NAME
             WHERE c.TABLE_NAME = :tbl AND c.CONSTRAINT_TYPE = 'P' ORDER BY cc.POSITION
            """, new { tbl = table }, ct)).ToList();
        if (pk.Count == 0) pk = [cols[0].Name];   // no PK (e.g. a view): the first column addresses rows

        // Single-column foreign keys → lookup on the referenced table.
        var fks = (await _sql.QueryAsync<GenFk>("""
            SELECT cc.COLUMN_NAME AS ColumnName, rc.TABLE_NAME AS RefTable, rcc.COLUMN_NAME AS RefColumn
              FROM USER_CONSTRAINTS c
              JOIN USER_CONS_COLUMNS cc ON cc.CONSTRAINT_NAME = c.CONSTRAINT_NAME
              JOIN USER_CONSTRAINTS rc ON rc.CONSTRAINT_NAME = c.R_CONSTRAINT_NAME
              JOIN USER_CONS_COLUMNS rcc ON rcc.CONSTRAINT_NAME = rc.CONSTRAINT_NAME AND rcc.POSITION = cc.POSITION
             WHERE c.TABLE_NAME = :tbl AND c.CONSTRAINT_TYPE = 'R'
               AND (SELECT COUNT(*) FROM USER_CONS_COLUMNS x WHERE x.CONSTRAINT_NAME = c.CONSTRAINT_NAME) = 1
            """, new { tbl = table }, ct)).GroupBy(f => f.ColumnName).ToDictionary(g => g.Key, g => g.First());

        // 'Y'/'N' check constraints → toggles. SEARCH_CONDITION is a LONG, so read it as text here.
        var checks = await _sql.QueryAsync<GenCheck>("""
            SELECT cc.COLUMN_NAME AS ColumnName, c.SEARCH_CONDITION_VC AS Condition
              FROM USER_CONSTRAINTS c JOIN USER_CONS_COLUMNS cc ON cc.CONSTRAINT_NAME = c.CONSTRAINT_NAME
             WHERE c.TABLE_NAME = :tbl AND c.CONSTRAINT_TYPE = 'C'
            """, new { tbl = table }, ct);
        var ynColumns = checks.Where(c => c.Condition is not null && Regex.IsMatch(c.Condition, @"IN\s*\(\s*'Y'\s*,\s*'N'\s*\)|IN\s*\(\s*'N'\s*,\s*'Y'\s*\)", RegexOptions.IgnoreCase))
            .Select(c => c.ColumnName).ToHashSet(StringComparer.Ordinal);

        static bool Audit(string c) => c.EndsWith("_CR_UID") || c.EndsWith("_CR_DT") || c.EndsWith("_UPD_UID") || c.EndsWith("_UPD_DT");
        var tableCols = cols.ToDictionary(c => c.Name, c => new UiColumnInfo(c.DataType, c.CharLength, null, null, c.NullableYn == "Y", c.DefaultLength > 0));
        // COMP_SHORT_NAME → compShortName: the same field ids /api/master uses ($ and # dropped).
        static string Camel(string col)
        {
            var parts = Regex.Replace(col.ToLowerInvariant(), "[^a-z0-9_]", "").Split('_', StringSplitOptions.RemoveEmptyEntries);
            var id = parts[0] + string.Concat(parts.Skip(1).Select(w => char.ToUpperInvariant(w[0]) + w[1..]));
            return char.IsLetter(id[0]) ? id : "f" + id;
        }
        // OM_BANK_BRANCH → "Bank Branch": module prefixes mean nothing to a user.
        var title = string.IsNullOrWhiteSpace(req.Title)
            ? UiCompiler.GuessLabel(Regex.Replace(table, "^(ERP_)?(OM|FM|OT|FT|OS|OR|ADM|HRM|HRT|MT|PM)_", ""), table, null)
            : req.Title.Trim();
        var uid = Uid();
        // All or nothing: a generator failure must not leave half a screen behind.
        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        // A single numeric surrogate key (…_SYS_ID / …_ID) is numbered by the server, not typed.
        var keyGen = pk.Count == 1 && tableCols[pk[0]].Kind == "number" && Regex.IsMatch(pk[0], "_(SYS_)?ID$") ? "MAX+1" : "NONE";

        await _sql.ExecuteAsync("""
            INSERT INTO UI_SCREEN (SCR_ID, SCR_KIND, SCR_TITLE_EN, SCR_SUBTITLE_EN, SCR_ICON, SCR_PAGE_SIZE, SCR_CR_UID)
            VALUES (:scr, 'MASTER', :title, :sub, 'Database', 30, :p_uid)
            """, new { scr, title = Cut(title, 100), sub = $"Generated from {table} — refine labels, then publish.", p_uid = uid }, ct);
        await _sql.ExecuteAsync("""
            INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_TABLE, SRC_KEY_COLS, SRC_KEY_GEN, SRC_CR_UID)
            VALUES (:scr, 'main', 'MAIN', :tbl, :keys, :keyGen, :p_uid)
            """, new { scr, tbl = table, keys = string.Join(",", pk), keyGen, p_uid = uid }, ct);
        await _sql.ExecuteAsync("""
            INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_TITLE_EN, SEC_SEQ, SEC_COLS, SEC_CR_UID)
            VALUES (:scr, 'details', 'Details', 10, 3, :p_uid)
            """, new { scr, p_uid = uid }, ct);

        // Composite foreign keys → dependent lists (Area needs City and Country), wired to the sibling fields.
        var chain = await FkChainAsync(table, uid, ct);

        var listed = 0;
        var seq = 0;
        foreach (var c in cols.Where(c => !Audit(c.Name) && c.DataType is not ("BLOB" or "RAW" or "LONG" or "LONG RAW")))
        {
            seq += 10;
            var isKey = pk.Contains(c.Name);
            var kind = tableCols[c.Name].Kind;
            // A Y/N check constraint, or the house naming for a one-character flag (…_FLAG, …_YN).
            var flag = ynColumns.Contains(c.Name) || (kind == "string" && c.CharLength == 1 && Regex.IsMatch(c.Name, "_(FLAG|YN)$"));
            var widget = flag ? "toggle"
                : kind == "date" ? "date"
                : kind == "number" ? "number"
                : kind == "lob" || (kind == "string" && c.CharLength > 200) ? "textarea"
                : "text";
            string? lookupId = null;
            string? depsJson = null;
            if (widget is "text" or "number" && chain.TryGetValue(c.Name, out var link))
            {
                lookupId = link.Lookup;
                widget = "select";
                var deps = link.Deps.Where(d => cols.Any(x => x.Name == d.Column)).Select(d => new { param = d.Param, field = Camel(d.Column) }).ToList();
                depsJson = deps.Count > 0 ? JsonSerializer.Serialize(deps) : null;
            }
            else if (widget is "text" or "number" && fks.TryGetValue(c.Name, out var fk))
            {
                lookupId = await EnsureLookupAsync(fk, uid, ct);
                if (lookupId is not null) widget = "select";
            }
            var inList = isKey || (listed < 4 && kind == "string" && widget is "text" or "select");
            if (inList && !isKey) listed++;
            var generatedKey = isKey && keyGen != "NONE";
            var required = !isKey && c.NullableYn == "N" && !(c.DefaultLength > 0) && widget != "toggle";
            await _sql.ExecuteAsync("""
                INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_ID, FLD_COLUMN, FLD_LABEL_EN, FLD_WIDGET, FLD_SEC, FLD_SEQ, FLD_REQUIRED,
                                      FLD_READONLY, FLD_UPPER, FLD_LOOKUP, FLD_LOOKUP_DEPS, FLD_FLAG_VALUES, FLD_DEFAULT, FLD_IN_LIST, FLD_LIST_SEQ,
                                      FLD_SEARCHABLE, FLD_CR_UID)
                VALUES (:scr, :id, :col, :lbl, :widget, 'details', :seq, :req, :ro, :upr, :lkp, :deps, :flags, :dflt, :inList, :listSeq,
                        :search, :p_uid)
                """, new
            {
                scr, id = Camel(c.Name), col = c.Name, lbl = Cut(UiCompiler.GuessLabel(c.Name, c.Name, tableCols), 100), widget, seq,
                req = (isKey && !generatedKey) || required ? "Y" : "N", ro = generatedKey ? "Y" : isKey ? "NEW_ONLY" : "N",
                upr = isKey && kind == "string" ? "Y" : "N", lkp = lookupId, deps = depsJson,
                flags = widget == "toggle" ? "Y,N" : null, dflt = widget == "toggle" && c.NullableYn == "N" ? """{"const":"N"}""" : null,
                inList = inList ? "Y" : "N", listSeq = inList ? (int?)seq : null,
                search = inList && kind == "string" ? "Y" : "N", p_uid = uid,
            }, ct);
        }

        if (!string.IsNullOrWhiteSpace(req.MenuId))
            await _sql.ExecuteAsync("""
                MERGE INTO UI_MENU_SCREEN t USING DUAL ON (t.MS_MENU_ID = :menu)
                 WHEN MATCHED THEN UPDATE SET t.MS_SCR_ID = :scr, t.MS_UPD_UID = :p_uid, t.MS_UPD_DT = SYSDATE
                 WHEN NOT MATCHED THEN INSERT (MS_MENU_ID, MS_SCR_ID, MS_CR_UID) VALUES (:menu, :scr, :p_uid)
                """, new { menu = req.MenuId.Trim(), scr, p_uid = uid }, ct);

        await tx.CommitAsync(ct);
        return Ok(new { screenId = scr });
    }

    /// <summary>A STATIC lookup on a foreign key's target: its key as value, its first *_NAME (or other text) column as label.</summary>
    private async Task<string?> EnsureLookupAsync(GenFk fk, string uid, CancellationToken ct)
    {
        var id = $"fk_{fk.RefTable}_{fk.RefColumn}".ToLowerInvariant();
        if (id.Length > 40) id = id[..40];
        if (await _sql.ExecuteScalarAsync<decimal>("SELECT COUNT(*) FROM UI_LOOKUP WHERE LKP_ID = :id", new { id }, ct) > 0) return id;
        var refCols = await _sql.QueryAsync<GenColumn>("""
            SELECT COLUMN_NAME AS Name, DATA_TYPE AS DataType, CHAR_LENGTH AS CharLength, NULLABLE AS NullableYn, DEFAULT_LENGTH AS DefaultLength
              FROM USER_TAB_COLUMNS WHERE TABLE_NAME = :t ORDER BY COLUMN_ID
            """, new { t = fk.RefTable }, ct);
        var label = refCols.FirstOrDefault(c => c.Name.EndsWith("_NAME") && !c.Name.EndsWith("SHORT_NAME"))?.Name
                    ?? refCols.FirstOrDefault(c => c.Name != fk.RefColumn && c.DataType is "VARCHAR2" or "NVARCHAR2")?.Name
                    ?? fk.RefColumn;
        await _sql.ExecuteAsync("""
            INSERT INTO UI_LOOKUP (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID)
            VALUES (:id, :src, :val, :lbl, :lbl, 'STATIC', 500, :p_uid)
            """, new { id, src = fk.RefTable, val = fk.RefColumn, lbl = label, p_uid = uid }, ct);
        return id;
    }

    // ── Helpers ─────────────────────────────────────────────────────────────

    private async Task<Dictionary<string, string>> ColumnsOf(string table, CancellationToken ct)
    {
        if (_columns is null)
        {
            var all = await _sql.QueryAsync<(string Table, string Column, string Type)>("""
                SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE FROM USER_TAB_COLUMNS WHERE TABLE_NAME LIKE 'UI\_%' ESCAPE '\'
                """, ct: ct);
            _columns = all.GroupBy(c => c.Table).ToDictionary(g => g.Key, g => g.ToDictionary(c => c.Column, c => c.Type, StringComparer.Ordinal), StringComparer.Ordinal);
        }
        return _columns.GetValueOrDefault(table) ?? new Dictionary<string, string>();
    }

    private static bool IsAudit(string col) => col.EndsWith("_CR_UID") || col.EndsWith("_CR_DT") || col.EndsWith("_UPD_UID") || col.EndsWith("_UPD_DT");

    private static bool TryValue(JsonElement v, string type, out object? value)
    {
        value = null;
        if (v.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined) return true;
        switch (type)
        {
            case "NUMBER":
                if (v.ValueKind == JsonValueKind.Number) { value = v.GetDecimal(); return true; }
                var s = v.ValueKind == JsonValueKind.String ? v.GetString()!.Trim() : "";
                if (s.Length == 0) return true;
                if (!decimal.TryParse(s, NumberStyles.Number, CultureInfo.InvariantCulture, out var d)) return false;
                value = d;
                return true;
            case "DATE":
                return false;   // no designer column is a date the client sets
            default:
                // JSON columns arrive as objects/arrays; store their text. Blank text → NULL (Oracle's '' is NULL anyway).
                value = v.ValueKind == JsonValueKind.String ? (string.IsNullOrEmpty(v.GetString()) ? null : v.GetString())
                    : v.ValueKind is JsonValueKind.True ? "Y" : v.ValueKind is JsonValueKind.False ? "N" : v.GetRawText();
                return true;
        }
    }

    private async Task<IActionResult> Exec(string sql, DynamicParameters p, CancellationToken ct)
    {
        try
        {
            var n = await _sql.ExecuteAsync(sql, p, ct);
            return Ok(new { rows = n });
        }
        catch (Exception ex) when (ex.GetType().FullName == "Oracle.ManagedDataAccess.Client.OracleException")
        {
            return BadRequest(new { message = Friendly(ex.Message) });
        }
    }

    /// <summary>The designer's validation is the tables' constraints; say which one in plain words.</summary>
    private static string Friendly(string msg)
    {
        var name = Regex.Match(msg, @"\(([^)]*)\)").Groups[1].Value;
        if (msg.Contains("ORA-02290")) return $"Not an allowed value ({name}).";
        if (msg.Contains("ORA-02291")) return $"That refers to something that doesn't exist ({name}).";
        if (msg.Contains("ORA-02292")) return $"Still in use elsewhere ({name}) — remove those references first.";
        if (msg.Contains("ORA-00001")) return $"That id is already taken ({name}).";
        if (msg.Contains("ORA-12899")) return "Value too long for that setting.";
        if (msg.Contains("ORA-01400")) return "A required setting is missing.";
        if (msg.Contains("ORA-40441") || msg.Contains("ORA-40442")) return "Not valid JSON.";
        return msg.Split('\n')[0];
    }

    private async Task<List<Dictionary<string, object?>>> Rows(string sql, object? p, CancellationToken ct) =>
        (await _sql.QueryAsync<dynamic>(sql, p, ct))
            .Select(r => ((IDictionary<string, object?>)r).ToDictionary(kv => kv.Key, kv => kv.Value is DBNull ? null : kv.Value))
            .ToList();

    private string Uid()
    {
        var id = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "SYSTEM";
        return id.Length <= 10 ? id : id[..10];
    }

    private static string Cut(string s, int max) => s.Length <= max ? s : s[..max];

    private sealed class GenColumn
    {
        public string Name { get; set; } = "";
        public string DataType { get; set; } = "";
        public int? CharLength { get; set; }
        public string NullableYn { get; set; } = "Y";
        public int? DefaultLength { get; set; }
    }

    private sealed class GenFk
    {
        public string ColumnName { get; set; } = "";
        public string RefTable { get; set; } = "";
        public string RefColumn { get; set; } = "";
        public string ConstraintName { get; set; } = "";
    }

    private sealed class GenCheck
    {
        public string ColumnName { get; set; } = "";
        public string? Condition { get; set; }
    }

    /// <summary>
    /// One column of a screen's tables, named as the designer expects. The names are spelled out
    /// because the JSON camel-case policy turns an anonymous COLUMN_NAME into "columN_NAME", which
    /// left the Builder's palette and the totals card with no columns to offer.
    /// </summary>
    private sealed record ColumnFact(
        [property: JsonPropertyName("TABLE_NAME")] string Table,
        [property: JsonPropertyName("COLUMN_NAME")] string Column,
        [property: JsonPropertyName("DATA_TYPE")] string DataType,
        [property: JsonPropertyName("CHAR_LENGTH")] int? CharLength,
        [property: JsonPropertyName("NULLABLE")] string Nullable);
}
