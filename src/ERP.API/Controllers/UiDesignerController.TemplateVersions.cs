using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Dapper;
using ERP.API.Metadata;
using ERP.Persistence.Services;
using Microsoft.AspNetCore.Mvc;

namespace ERP.API.Controllers;

/// <summary>
/// Screen Builder, Phase 4 — templates made from screens, their versions, and keeping screens in
/// step with them (db/ui/24_UI_TEMPLATE_VERSION.sql).
///
/// "from-screen" turns a screen's draft into a template body: every field gets a ROLE named after its
/// column without the table prefix (PH_SUPP_CODE → suppCode, matched as ^[A-Z0-9]+_SUPP_CODE$), and
/// every reference between fields (formulas, rules, defaults, lookup links) becomes "@role", so the
/// template fits another table with the same column names (OT_SO_HEAD from OT_PO_HEAD).
///
/// A screen remembers the template version it was built from. When the template moves on, "review"
/// lists what changed between that version and the latest (fields and sections added, changed,
/// removed), resolved against the screen's own tables; the admin picks what to bring in, which lands
/// as draft changes — users see them once the screen is published again.
/// </summary>
public sealed partial class UiDesignerController
{
    /// <summary>A reference no screen can resolve: it makes the expression holding it drop out when a template builds.</summary>
    private const string Unresolvable = "@missing.missing";

    public sealed record SaveTemplateRequest(string ScreenId, string? TemplateId, string? Name, string? Description, string? Note);
    public sealed record TemplateMetaRequest(string? Name, string? Description, bool? Hidden);
    public sealed record ReviewApplyRequest(List<string>? Apply);

    /// <summary>Template JSON key → the UI_FIELD columns it sets, and how the review names it.</summary>
    private static readonly Dictionary<string, (string[] Cols, string Text)> FieldProps = new(StringComparer.Ordinal)
    {
        ["label"] = (["FLD_LABEL_EN"], "label"), ["labelAr"] = (["FLD_LABEL_AR"], "Arabic label"), ["widget"] = (["FLD_WIDGET"], "field type"),
        ["required"] = (["FLD_REQUIRED"], "required"), ["readonly"] = (["FLD_READONLY"], "can be changed"), ["hidden"] = (["FLD_HIDDEN"], "hidden"),
        ["upper"] = (["FLD_UPPER"], "capitals"), ["min"] = (["FLD_MIN"], "lowest"), ["max"] = (["FLD_MAX"], "highest"),
        ["width"] = (["FLD_LIST_WIDTH"], "column width"), ["total"] = (["FLD_TOTAL"], "column total"),
        ["list"] = (["FLD_IN_LIST", "FLD_LIST_SEQ"], "list column"), ["listLabel"] = (["FLD_LIST_LABEL_EN"], "list header"),
        ["listKind"] = (["FLD_LIST_KIND"], "list column kind"), ["listSecondary"] = (["FLD_SECONDARY"], "small screens"),
        ["search"] = (["FLD_SEARCHABLE"], "search"), ["lookup"] = (["FLD_LOOKUP"], "dropdown list"), ["default"] = (["FLD_DEFAULT"], "starting value"),
        ["calc"] = (["FLD_CALC", "FLD_READONLY"], "formula"), ["deps"] = (["FLD_LOOKUP_DEPS"], "list depends on"), ["fill"] = (["FLD_LOOKUP_FILL"], "fills in"),
        ["visible"] = (["FLD_VISIBLE_RULE"], "show only when"), ["readonlyRule"] = (["FLD_READONLY_RULE"], "locked when"),
        ["requiredRule"] = (["FLD_REQUIRED_RULE"], "required when"), ["options"] = (["FLD_OPTIONS"], "choices"),
        ["placeholder"] = (["FLD_PLACEHOLDER_EN"], "placeholder"), ["help"] = (["FLD_HELP_EN"], "help text"),
        ["flagValues"] = (["FLD_FLAG_VALUES"], "on/off values"), ["section"] = (["FLD_SEC"], "place"), ["seq"] = (["FLD_SEQ"], "order"),
    };

    private static readonly Dictionary<string, (string Col, string Text)> SectionProps = new(StringComparer.Ordinal)
    {
        ["title"] = ("SEC_TITLE_EN", "title"), ["titleAr"] = ("SEC_TITLE_AR", "Arabic title"), ["cols"] = ("SEC_COLS", "fields per row"),
        ["collapsed"] = ("SEC_COLLAPSED", "folded"), ["parent"] = ("SEC_PARENT_ID", "tab"), ["seq"] = ("SEC_SEQ", "order"),
    };

    // ── Save a screen as a template ─────────────────────────────────────────

    /// <summary>A new template from a screen, or (TemplateId) the next version of a template saved from screens.</summary>
    [HttpPost("templates/from-screen")]
    public async Task<IActionResult> SaveAsTemplate([FromBody] SaveTemplateRequest req, CancellationToken ct)
    {
        var scr = (req.ScreenId ?? "").Trim();
        var screen = (await Rows("SELECT * FROM UI_SCREEN WHERE SCR_ID = :scr", new { scr }, ct)).FirstOrDefault();
        if (screen is null) return NotFound(new { message = $"Screen '{scr}' does not exist." });
        var (body, layout) = await BodyFromScreenAsync(scr, screen, ct);
        if (body is null) return BadRequest(new { message = layout });
        var uid = Uid();
        var note = Cut((req.Note ?? "").Trim(), 250);

        string id;
        int version;
        var p = new DynamicParameters();
        p.Add("body", new OracleClobParameter(body.ToJsonString()));
        p.Add("p_uid", uid);
        p.Add("note", note.Length > 0 ? note : null);
        if (!string.IsNullOrWhiteSpace(req.TemplateId))
        {
            id = req.TemplateId.Trim();
            var row = (await _sql.QueryAsync<(string? System, decimal Version)>(
                "SELECT TPL_SYSTEM, TPL_VERSION FROM UI_TEMPLATE WHERE TPL_ID = :id", new { id }, ct)).FirstOrDefault();
            if (row.System is null) return NotFound(new { message = $"Template '{id}' does not exist." });
            if (row.System == "Y") return BadRequest(new { message = "A built-in template can't be overwritten — save as a new template instead." });
            version = (int)row.Version + 1;
            p.Add("id", id);
            p.Add("ver", version);
            p.Add("name", string.IsNullOrWhiteSpace(req.Name) ? null : Cut(req.Name.Trim(), 100));
            p.Add("descr", string.IsNullOrWhiteSpace(req.Description) ? null : Cut(req.Description.Trim(), 400));
            await using var tx = await _db.Database.BeginTransactionAsync(ct);
            await _sql.ExecuteAsync("""
                UPDATE UI_TEMPLATE SET TPL_BODY = :body, TPL_VERSION = :ver, TPL_NAME_EN = NVL(:name, TPL_NAME_EN), TPL_DESC_EN = NVL(:descr, TPL_DESC_EN),
                       TPL_UPD_UID = :p_uid, TPL_UPD_DT = SYSDATE WHERE TPL_ID = :id
                """, p, ct);
            await _sql.ExecuteAsync("INSERT INTO UI_TEMPLATE_VERSION (TV_TPL_ID, TV_VERSION, TV_BODY, TV_NOTE, TV_CR_UID) VALUES (:id, :ver, :body, :note, :p_uid)", p, ct);
            await _sql.ExecuteAsync("UPDATE UI_SCREEN SET SCR_TEMPLATE_ID = :id, SCR_TEMPLATE_VER = :ver WHERE SCR_ID = :scr", new { id, ver = version, scr }, ct);
            await tx.CommitAsync(ct);
        }
        else
        {
            var name = (req.Name ?? "").Trim();
            if (name.Length == 0) return BadRequest(new { message = "Give the template a name." });
            var slug = Regex.Replace(name.ToLowerInvariant(), "[^a-z0-9]+", "_").Trim('_');
            if (slug.Length == 0 || !char.IsLetter(slug[0])) slug = "tpl_" + slug;
            slug = slug.Length > 36 ? slug[..36] : slug;
            var taken = (await _sql.QueryAsync<string>("SELECT TPL_ID FROM UI_TEMPLATE WHERE TPL_ID LIKE :q", new { q = slug + "%" }, ct)).ToHashSet();
            id = slug;
            for (var n = 2; taken.Contains(id); n++) id = $"{slug}_{n}";
            version = 1;
            p.Add("id", id);
            p.Add("ver", version);
            p.Add("layout", layout);
            p.Add("name", Cut(name, 100));
            p.Add("descr", string.IsNullOrWhiteSpace(req.Description) ? $"Saved from the screen {Str(screen, "SCR_TITLE_EN")} ({scr})." : Cut(req.Description.Trim(), 400));
            p.Add("icon", Str(screen, "SCR_ICON"));
            p.Add("scr", scr);
            await using var tx = await _db.Database.BeginTransactionAsync(ct);
            await _sql.ExecuteAsync("""
                INSERT INTO UI_TEMPLATE (TPL_ID, TPL_LAYOUT, TPL_NAME_EN, TPL_DESC_EN, TPL_ICON, TPL_SEQ, TPL_VERSION, TPL_SYSTEM, TPL_BODY, TPL_FROM_SCR_ID, TPL_CR_UID)
                VALUES (:id, :layout, :name, :descr, :icon, 100, :ver, 'N', :body, :scr, :p_uid)
                """, p, ct);
            await _sql.ExecuteAsync("INSERT INTO UI_TEMPLATE_VERSION (TV_TPL_ID, TV_VERSION, TV_BODY, TV_NOTE, TV_CR_UID) VALUES (:id, :ver, :body, :note, :p_uid)", p, ct);
            // The screen is now the template's own: it doesn't need to review its own changes.
            await _sql.ExecuteAsync("UPDATE UI_SCREEN SET SCR_TEMPLATE_ID = :id, SCR_TEMPLATE_VER = :ver WHERE SCR_ID = :scr", new { id, ver = version, scr }, ct);
            await tx.CommitAsync(ct);
        }
        return Ok(new { templateId = id, version });
    }

    /// <summary>A screen's draft as a template body (or null and why not).</summary>
    private async Task<(JsonObject? Body, string LayoutOrError)> BodyFromScreenAsync(string scr, Dictionary<string, object?> screen, CancellationToken ct)
    {
        var sources = await Rows("SELECT * FROM UI_SOURCE WHERE SRC_SCR_ID = :scr ORDER BY CASE SRC_ROLE WHEN 'MAIN' THEN 0 ELSE 1 END, SRC_SEQ, SRC_ID", new { scr }, ct);
        var sections = await Rows("SELECT * FROM UI_SECTION WHERE SEC_SCR_ID = :scr ORDER BY SEC_SEQ, SEC_ID", new { scr }, ct);
        var fields = await Rows("SELECT * FROM UI_FIELD WHERE FLD_SCR_ID = :scr ORDER BY FLD_SRC, FLD_SEQ, FLD_ID", new { scr }, ct);
        var actRows = await Rows("SELECT * FROM UI_ACTION WHERE ACT_SCR_ID = :scr ORDER BY ACT_SEQ, ACT_ID", new { scr }, ct);
        if (sources.Count == 0) return (null, "The screen has no tables.");
        var kind = Str(screen, "SCR_KIND") ?? "MASTER";
        if (kind is not ("MASTER" or "DOCUMENT")) return (null, "Only master and transaction screens can become templates.");

        // Fields a behaviour fills (a line's tax, the reference's date) travel even though they have no column.
        var screenBehaviours = Str(screen, "SCR_BEHAVIOURS") is { Length: > 0 } sb0 ? JsonNode.Parse(sb0) as JsonArray : null;
        var behaviourFills = UiBehaviours.Filled(screenBehaviours is null ? null : JsonDocument.Parse(screenBehaviours.ToJsonString()).RootElement.Clone());

        // Roles: the column without its table prefix, unique within the source.
        var role = new Dictionary<string, (string Slot, string Role)>(StringComparer.Ordinal);   // field id → role
        var matchOf = new Dictionary<string, string>(StringComparer.Ordinal);                      // field id → column pattern
        var skip = new HashSet<string>(StringComparer.Ordinal);
        foreach (var src in sources)
        {
            var sid = Str(src, "SRC_ID")!;
            var table = Str(src, "SRC_TABLE")!;
            var meta = await TableMetaAsync(table, ct);
            var prefix = meta?.Cols.Select(c => c.Name.Split('_')[0]).GroupBy(x => x).OrderByDescending(g => g.Count()).First().Key;
            var keys = (Str(src, "SRC_KEY_COLS") ?? "").Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries).ToList();
            var keyGen = Str(src, "SRC_KEY_GEN") ?? "NONE";
            var links = (Str(src, "SRC_LINK_COLS") ?? "").Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries).Select(x => x.Split('=')[0]).ToHashSet();
            var comp = Str(src, "SRC_COMP_COL");
            var used = new HashSet<string>(StringComparer.Ordinal);
            foreach (var f in fields.Where(f => Str(f, "FLD_SRC") == sid))
            {
                var fid = Str(f, "FLD_ID")!;
                var col = Str(f, "FLD_COLUMN");
                // Left to the builder, which makes them itself: generated keys, header links, the company column.
                // Fields only a hook can fill (no column, no formula) don't travel either.
                var typedKey = col is not null && keys.Count == 1 && keys[0] == col && keyGen == "NONE";
                if (Str(f, "FLD_FRZ_FLAG") == "Y" || (col is not null && (keys.Contains(col) && !typedKey || links.Contains(col) || col == comp))
                    || (col is null && Str(f, "FLD_CALC") is null && !behaviourFills.Contains($"{sid}.{fid}"))) { skip.Add(fid); continue; }
                string r;
                if (col is null) r = fid;
                else
                {
                    var tail = prefix is not null && col.StartsWith(prefix + "_", StringComparison.Ordinal) ? col[(prefix.Length + 1)..] : col;
                    r = Camel(tail);
                    matchOf[fid] = typedKey ? "$pk" : tail == col ? $"^{Regex.Escape(col)}$" : $"^[A-Z0-9]+_{Regex.Escape(tail)}$";
                }
                var unique = r;
                for (var n = 2; !used.Add(unique); n++) unique = $"{r}{n}";
                role[fid] = (sid, unique);
            }
        }
        var lineIds = sources.Where(s => Str(s, "SRC_ROLE") != "MAIN").Select(s => Str(s, "SRC_ID")!).ToHashSet(StringComparer.Ordinal);

        // References between fields become roles; anything pointing at a field left out stays as it is
        // (and the builder then leaves that rule or formula out on the new screen).
        JsonNode? Tokenize(JsonNode? n, string slot, string? parentKey = null) => n switch
        {
            null => null,
            JsonObject o => new JsonObject(o.Select(kv => KeyValuePair.Create(
                parentKey == "fill-map" ? Ref(kv.Key, slot) : kv.Key,
                Tokenize(kv.Value, slot, kv.Key is "ctx" or "menu" or "const" or "today" or "now" or "type" ? "literal" : kv.Key == "show" ? "fill-map" : kv.Key)))),
            JsonArray a => new JsonArray(a.Select(x => Tokenize(x, slot, parentKey)).ToArray()),
            JsonValue v when parentKey != "literal" && v.TryGetValue<string>(out var s) => JsonValue.Create(Ref(s, slot)),
            _ => n.DeepClone(),
        };
        string Ref(string s, string slot)
        {
            if (role.TryGetValue(s, out var r)) return r.Slot == slot ? $"@{r.Role}" : $"@{r.Slot}.{r.Role}";
            if (s.StartsWith("$parent.", StringComparison.Ordinal) && role.TryGetValue(s[8..], out var pr)) return $"$parent.@{pr.Slot}.{pr.Role}";
            // A field this screen keeps but the template leaves out — one a server hook fills, or the
            // company column. Point at a role nothing can resolve, so the formula, rule or default that
            // mentions it is dropped when the template builds a screen, rather than naming a missing field.
            if (skip.Contains(s) || (s.StartsWith("$parent.", StringComparison.Ordinal) && skip.Contains(s[8..]))) return Unresolvable;
            return lineIds.Contains(s) ? $"#{s}" : s;
        }
        JsonNode? JsonCol(Dictionary<string, object?> f, string col, string slot, bool fillMap = false) =>
            Str(f, col) is { Length: > 0 } text ? Tokenize(JsonNode.Parse(text), slot, fillMap ? "fill-map" : null) : null;

        var main = sources[0];
        var txnCol = (Str(main, "SRC_FILTER") is { } filter ? JsonNode.Parse(filter) as JsonArray : null)?
            .FirstOrDefault(e => e?["menu"]?.GetValue<string>() == "txnCode")?["col"]?.GetValue<string>();
        var headline = Str(screen, "SCR_DISPLAY_FLD");

        var tFields = new JsonArray();
        foreach (var f in fields)
        {
            var fid = Str(f, "FLD_ID")!;
            if (skip.Contains(fid) || !role.TryGetValue(fid, out var r)) continue;
            var o = new JsonObject { ["slot"] = r.Slot, ["role"] = r.Role };
            if (matchOf.TryGetValue(fid, out var m)) o["match"] = m;
            void S(string key, string col) { if (Str(f, col) is { Length: > 0 } v) o[key] = v; }
            void B(string key, string col) { if (Str(f, col) == "Y") o[key] = true; }
            void N(string key, string col) { if (Dec(f.GetValueOrDefault(col)) is { } d) o[key] = d; }
            void J(string key, string col) { if (JsonCol(f, col, r.Slot, key == "fill") is { } j) o[key] = j; }
            S("label", "FLD_LABEL_EN"); S("labelAr", "FLD_LABEL_AR"); S("widget", "FLD_WIDGET"); S("section", "FLD_SEC");
            N("seq", "FLD_SEQ"); S("readonly", "FLD_READONLY"); B("required", "FLD_REQUIRED"); B("hidden", "FLD_HIDDEN"); B("upper", "FLD_UPPER");
            N("min", "FLD_MIN"); N("max", "FLD_MAX"); N("width", "FLD_LIST_WIDTH"); if (Str(f, "FLD_TOTAL") == "SUM") o["total"] = true;
            B("list", "FLD_IN_LIST"); S("listLabel", "FLD_LIST_LABEL_EN"); S("listKind", "FLD_LIST_KIND"); B("listSecondary", "FLD_SECONDARY");
            B("search", "FLD_SEARCHABLE"); S("lookup", "FLD_LOOKUP"); S("placeholder", "FLD_PLACEHOLDER_EN"); S("help", "FLD_HELP_EN");
            S("flagValues", "FLD_FLAG_VALUES");
            J("default", "FLD_DEFAULT"); J("calc", "FLD_CALC"); J("deps", "FLD_LOOKUP_DEPS"); J("fill", "FLD_LOOKUP_FILL");
            J("visible", "FLD_VISIBLE_RULE"); J("readonlyRule", "FLD_READONLY_RULE"); J("requiredRule", "FLD_REQUIRED_RULE");
            if (Str(f, "FLD_OPTIONS") is { Length: > 0 } opts) o["options"] = JsonNode.Parse(opts);
            if (fid == headline) o["headline"] = true;
            if (Str(f, "FLD_COLUMN") is null && Str(f, "FLD_CALC") is null) o["virtual"] = true;
            if (r.Slot == Str(main, "SRC_ID") && Str(f, "FLD_COLUMN") is { } c && c == txnCol) o["filterMenu"] = "txnCode";
            tFields.Add(o);
        }

        var tActions = new JsonArray();
        foreach (var act in actRows)
        {
            var o = new JsonObject { ["id"] = Str(act, "ACT_ID"), ["type"] = Str(act, "ACT_TYPE"), ["target"] = Str(act, "ACT_TARGET") };
            void S(string key, string col) { if (Str(act, col) is { Length: > 0 } v) o[key] = v; }
            S("label", "ACT_LABEL_EN"); S("labelAr", "ACT_LABEL_AR"); S("icon", "ACT_ICON"); S("place", "ACT_PLACE");
            S("confirm", "ACT_CONFIRM_EN"); S("perm", "ACT_PERM");
            o["seq"] = Dec(act.GetValueOrDefault("ACT_SEQ")) ?? 0;
            // "params" maps the procedure's argument names to field values: the names stay, the values become roles.
            if (JsonCol(act, "ACT_PARAMS", "main") is { } prm) o["params"] = prm;
            if (JsonCol(act, "ACT_ENABLE_RULE", "main") is { } en) o["enable"] = en;
            tActions.Add(o);
        }

        var tSections = new JsonArray();
        foreach (var s in sections.Where(s => Str(s, "SEC_FRZ_FLAG") != "Y" && Str(s, "SEC_COMPONENT") is null))
        {
            var o = new JsonObject { ["id"] = Str(s, "SEC_ID"), ["kind"] = Str(s, "SEC_KIND") ?? "SECTION" };
            if (Str(s, "SEC_PARENT_ID") is { } parent) o["parent"] = parent;
            if (Str(s, "SEC_TITLE_EN") is { } t) o["title"] = t;
            if (Str(s, "SEC_TITLE_AR") is { } ta) o["titleAr"] = ta;
            o["seq"] = Dec(s.GetValueOrDefault("SEC_SEQ")) ?? 0;
            o["cols"] = Dec(s.GetValueOrDefault("SEC_COLS")) ?? 2;
            if (Str(s, "SEC_COLLAPSED") == "Y") o["collapsed"] = true;
            if (Str(s, "SEC_SRC") is { } g) o["grid"] = $"#{g}";
            tSections.Add(o);
        }

        var slots = new JsonArray();
        var rest = new JsonObject();
        foreach (var src in sources)
        {
            var sid = Str(src, "SRC_ID")!;
            var isMain = Str(src, "SRC_ROLE") == "MAIN";
            var gridTitle = Str(sections.FirstOrDefault(s => Str(s, "SEC_SRC") == sid) ?? new Dictionary<string, object?>(), "SEC_TITLE_EN");
            slots.Add(new JsonObject
            {
                ["id"] = sid, ["role"] = isMain ? "MAIN" : "LINE",
                ["label"] = isMain ? (lineIds.Count > 0 ? "Header table" : "Table") : $"{gridTitle ?? sid} table",
                ["hint"] = $"e.g. {Str(src, "SRC_TABLE")}",
            });
            var firstSection = fields.Where(f => Str(f, "FLD_SRC") == sid && !skip.Contains(Str(f, "FLD_ID")!) && Str(f, "FLD_SEC") is not null)
                .Select(f => Str(f, "FLD_SEC")).FirstOrDefault();
            rest[sid] = isMain ? new JsonObject { ["section"] = firstSection, ["mode"] = kind == "DOCUMENT" ? "skip" : "show" } : new JsonObject { ["mode"] = "skip" };
        }

        var body = new JsonObject
        {
            ["kind"] = kind, ["icon"] = Str(screen, "SCR_ICON"),
            ["hook"] = lineIds.Count > 0 ? "lines" : null,
            ["fromScreen"] = scr,
            ["slots"] = slots, ["sections"] = tSections, ["fields"] = tFields, ["rest"] = rest,
            ["behaviours"] = screenBehaviours is null ? null : Tokenize(screenBehaviours, "main"),
            ["actions"] = tActions.Count > 0 ? tActions : null,
        };
        return (body, kind == "DOCUMENT" ? "TRANSACTION" : "MASTER");
    }

    // ── Managing templates ──────────────────────────────────────────────────

    /// <summary>Every template, hidden ones too, with how many screens use it and how many are behind.</summary>
    [HttpGet("templates/manage")]
    public async Task<IActionResult> TemplateManageList(CancellationToken ct) =>
        Ok(await Rows("""
            SELECT t.TPL_ID, t.TPL_LAYOUT, t.TPL_NAME_EN, t.TPL_DESC_EN, t.TPL_ICON, t.TPL_VERSION, t.TPL_SYSTEM, t.TPL_FRZ_FLAG,
                   t.TPL_FROM_SCR_ID, NVL(t.TPL_UPD_DT, t.TPL_CR_DT) AS TPL_AT, NVL(t.TPL_UPD_UID, t.TPL_CR_UID) AS TPL_BY,
                   (SELECT COUNT(*) FROM UI_SCREEN s WHERE s.SCR_TEMPLATE_ID = t.TPL_ID) AS USED,
                   (SELECT COUNT(*) FROM UI_SCREEN s WHERE s.SCR_TEMPLATE_ID = t.TPL_ID AND NVL(s.SCR_TEMPLATE_VER, 0) < t.TPL_VERSION) AS BEHIND
              FROM UI_TEMPLATE t ORDER BY t.TPL_SEQ, t.TPL_NAME_EN
            """, null, ct));

    [HttpGet("templates/{id}/versions")]
    public async Task<IActionResult> TemplateVersions(string id, CancellationToken ct) =>
        Ok(await Rows("""
            SELECT TV_VERSION, TV_NOTE, TV_CR_UID, TV_CR_DT, DBMS_LOB.GETLENGTH(TV_BODY) AS BYTES
              FROM UI_TEMPLATE_VERSION WHERE TV_TPL_ID = :id ORDER BY TV_VERSION DESC
            """, new { id }, ct));

    /// <summary>Make an old version the current one again — as a new version, so nothing is lost.</summary>
    [HttpPost("templates/{id}/rollback/{version:int}")]
    public async Task<IActionResult> TemplateRollback(string id, int version, CancellationToken ct)
    {
        var sys = await _sql.ExecuteScalarAsync<string>("SELECT TPL_SYSTEM FROM UI_TEMPLATE WHERE TPL_ID = :id", new { id }, ct);
        if (sys is null) return NotFound(new { message = $"Template '{id}' does not exist." });
        if (sys == "Y") return BadRequest(new { message = "Built-in templates come from db/ui/seed/templates.sql — change them there." });
        if (await _sql.ExecuteScalarAsync<decimal>("SELECT COUNT(*) FROM UI_TEMPLATE_VERSION WHERE TV_TPL_ID = :id AND TV_VERSION = :version", new { id, version }, ct) == 0)
            return NotFound(new { message = $"Template '{id}' has no version {version}." });
        var batch = new SqlBatch();
        var args = new { id, version, p_uid = Uid(), note = $"Rolled back to v{version}" };
        // The body never leaves the database: CLOB to CLOB.
        batch.Add("""
            UPDATE UI_TEMPLATE t SET TPL_BODY = (SELECT TV_BODY FROM UI_TEMPLATE_VERSION WHERE TV_TPL_ID = :id AND TV_VERSION = :version),
                   TPL_VERSION = TPL_VERSION + 1, TPL_UPD_UID = :p_uid, TPL_UPD_DT = SYSDATE WHERE TPL_ID = :id
            """, args);
        batch.Add("""
            INSERT INTO UI_TEMPLATE_VERSION (TV_TPL_ID, TV_VERSION, TV_BODY, TV_NOTE, TV_CR_UID)
            SELECT TPL_ID, TPL_VERSION, TPL_BODY, :note, :p_uid FROM UI_TEMPLATE WHERE TPL_ID = :id
            """, args);
        var (sql, p) = batch.Build();
        await _sql.ExecuteAsync(sql, p, ct);
        return Ok(new { version = await _sql.ExecuteScalarAsync<decimal>("SELECT TPL_VERSION FROM UI_TEMPLATE WHERE TPL_ID = :id", new { id }, ct) });
    }

    /// <summary>Rename, describe, or hide from / show in the New Screen wizard.</summary>
    [HttpPost("templates/{id}/meta")]
    public async Task<IActionResult> TemplateMeta(string id, [FromBody] TemplateMetaRequest req, CancellationToken ct)
    {
        var n = await _sql.ExecuteAsync("""
            UPDATE UI_TEMPLATE SET TPL_NAME_EN = NVL(:name, TPL_NAME_EN), TPL_DESC_EN = NVL(:descr, TPL_DESC_EN),
                   TPL_FRZ_FLAG = NVL(:frz, TPL_FRZ_FLAG), TPL_UPD_UID = :p_uid, TPL_UPD_DT = SYSDATE WHERE TPL_ID = :id
            """, new
        {
            id, name = string.IsNullOrWhiteSpace(req.Name) ? null : Cut(req.Name.Trim(), 100),
            descr = string.IsNullOrWhiteSpace(req.Description) ? null : Cut(req.Description.Trim(), 400),
            frz = req.Hidden is null ? null : req.Hidden.Value ? "Y" : "N", p_uid = Uid(),
        }, ct);
        return n == 0 ? NotFound(new { message = $"Template '{id}' does not exist." }) : Ok(new { rows = n });
    }

    /// <summary>Delete a saved template (and its versions). Screens built from it keep working; they just lose the link.</summary>
    [HttpDelete("templates/{id}")]
    public async Task<IActionResult> TemplateDelete(string id, CancellationToken ct)
    {
        var sys = await _sql.ExecuteScalarAsync<string>("SELECT TPL_SYSTEM FROM UI_TEMPLATE WHERE TPL_ID = :id", new { id }, ct);
        if (sys is null) return NotFound(new { message = $"Template '{id}' does not exist." });
        if (sys == "Y") return BadRequest(new { message = "Built-in templates can be hidden, not deleted." });
        await _sql.ExecuteAsync("DELETE FROM UI_TEMPLATE WHERE TPL_ID = :id", new { id }, ct);
        return Ok(new { rows = 1 });
    }

    /// <summary>Screens whose template has a newer version than the one they were built from or last reviewed.</summary>
    [HttpGet("templates/behind")]
    public async Task<IActionResult> ScreensBehind(CancellationToken ct) =>
        Ok(await Rows("""
            SELECT s.SCR_ID, s.SCR_TEMPLATE_ID, s.SCR_TEMPLATE_VER, t.TPL_VERSION, t.TPL_NAME_EN FROM UI_SCREEN s
              JOIN UI_TEMPLATE t ON t.TPL_ID = s.SCR_TEMPLATE_ID WHERE NVL(s.SCR_TEMPLATE_VER, 0) < t.TPL_VERSION
            """, null, ct));

    // ── Review and bring in template changes ────────────────────────────────

    [HttpGet("screens/{scrId}/template-review")]
    public async Task<IActionResult> TemplateReview(string scrId, CancellationToken ct)
    {
        var review = await BuildReviewAsync(scrId, ct);
        return review.Error is not null ? BadRequest(new { message = review.Error }) : Ok(review.Public);
    }

    /// <summary>Bring in the chosen changes as draft rows, then mark the screen as up to date with the template.</summary>
    [HttpPost("screens/{scrId}/template-review")]
    public async Task<IActionResult> TemplateReviewApply(string scrId, [FromBody] ReviewApplyRequest req, CancellationToken ct)
    {
        var review = await BuildReviewAsync(scrId, ct);
        if (review.Error is not null) return BadRequest(new { message = review.Error });
        var want = (req.Apply ?? []).ToHashSet(StringComparer.Ordinal);
        var uid = Uid();
        var batch = new SqlBatch();
        var applied = 0;
        var skipped = new List<string>();
        // Sections before fields (a new field may sit in a new section); tabs before their sections.
        foreach (var c in review.Changes.Where(c => want.Contains(c.Id)).OrderBy(c => c.What == "section" ? c.Kind == "add" && c.SectionKind == "TAB" ? 0 : 1 : c.What == "action" ? 3 : 2))
        {
            if (!c.Applicable) { skipped.Add($"{c.Label}: {c.Note}"); continue; }
            // A new field whose new section wasn't brought in goes to the top of the form instead.
            if (c.NeedsSection is not null && !want.Contains($"s:{c.NeedsSection}")) c.Field!.Section = null;
            applied++;
            c.Apply!(batch, uid);
        }
        batch.Add("UPDATE UI_SCREEN SET SCR_TEMPLATE_VER = :ver, SCR_UPD_UID = :p_uid, SCR_UPD_DT = SYSDATE WHERE SCR_ID = :scr",
            new { ver = review.TemplateVersion, p_uid = uid, scr = scrId });
        var (sql, p) = batch.Build();
        try { await _sql.ExecuteAsync(sql, p, ct); }
        catch (Exception ex) when (ex.GetType().FullName == "Oracle.ManagedDataAccess.Client.OracleException")
        {
            return BadRequest(new { message = Friendly(ex.Message) });
        }
        return Ok(new { applied, skipped, version = review.TemplateVersion });
    }

    private sealed class ReviewChange
    {
        public string Id = "", Kind = "", What = "", Label = "", Slot = "";
        public string? SectionKind, Note;
        public List<string> Props = [];
        public bool Applicable = true;
        public Action<SqlBatch, string>? Apply;
        /// <summary>An added field's planned row, and the new section it sits in when that isn't on the screen yet.</summary>
        public BField? Field;
        public string? NeedsSection;
    }

    private sealed class Review
    {
        public string? Error;
        public int TemplateVersion;
        public List<ReviewChange> Changes = [];
        public object? Public;
    }

    private async Task<Review> BuildReviewAsync(string scr, CancellationToken ct)
    {
        var review = new Review();
        var screen = (await Rows("SELECT SCR_TEMPLATE_ID, SCR_TEMPLATE_VER FROM UI_SCREEN WHERE SCR_ID = :scr", new { scr }, ct)).FirstOrDefault();
        if (screen is null) { review.Error = $"Screen '{scr}' does not exist."; return review; }
        var tplId = Str(screen, "SCR_TEMPLATE_ID");
        if (tplId is null) { review.Error = "This screen wasn't built from a template."; return review; }
        var all = await TemplatesAsync(ct);
        var tpl = (await Rows("SELECT TPL_NAME_EN, TPL_VERSION, TPL_FRZ_FLAG FROM UI_TEMPLATE WHERE TPL_ID = :tplId", new { tplId }, ct)).FirstOrDefault();
        if (tpl is null) { review.Error = $"Template '{tplId}' no longer exists."; return review; }
        var current = (int)(Dec(tpl["TPL_VERSION"]) ?? 0);
        var from = (int)(Dec(screen.GetValueOrDefault("SCR_TEMPLATE_VER")) ?? 0);
        review.TemplateVersion = current;

        var newBody = all.TryGetValue(tplId, out var row) ? JsonNode.Parse(row.Body)!.AsObject()
            : JsonNode.Parse(await _sql.ExecuteScalarAsync<string>("SELECT TPL_BODY FROM UI_TEMPLATE WHERE TPL_ID = :tplId", new { tplId }, ct) ?? "{}")!.AsObject();
        var oldText = from == 0 ? null : await _sql.ExecuteScalarAsync<string>(
            "SELECT TV_BODY FROM UI_TEMPLATE_VERSION WHERE TV_TPL_ID = :tplId AND TV_VERSION = :fromVer", new { tplId, fromVer = from }, ct);
        var (newFields, newSections) = Flatten(newBody, all);
        var (oldFields, oldSections) = oldText is null ? (new Dictionary<string, JsonObject>(), new Dictionary<string, JsonObject>()) : Flatten(JsonNode.Parse(oldText)!.AsObject(), all);

        // The latest template resolved against this screen's own tables: what an added or changed field would be here.
        var sources = await Rows("SELECT SRC_ID, SRC_TABLE FROM UI_SOURCE WHERE SRC_SCR_ID = :scr", new { scr }, ct);
        var tables = sources.ToDictionary(s => Str(s, "SRC_ID")!, s => Str(s, "SRC_TABLE")!);
        var plan = await BuildPlanAsync(new TemplateRequest(tplId, tables, null, null, null, null, null, null, null, null, null), ct);
        var screenFields = await Rows("SELECT FLD_SRC, FLD_ID, FLD_COLUMN, FLD_FRZ_FLAG FROM UI_FIELD WHERE FLD_SCR_ID = :scr", new { scr }, ct);
        var screenSections = await Rows("SELECT SEC_ID, SEC_KIND FROM UI_SECTION WHERE SEC_SCR_ID = :scr", new { scr }, ct);
        var secIds = screenSections.Select(s => Str(s, "SEC_ID")!).ToHashSet(StringComparer.Ordinal);
        var fieldIds = screenFields.Select(f => Str(f, "FLD_ID")!).ToHashSet(StringComparer.Ordinal);

        Dictionary<string, object?>? OnScreen(string slot, string? column, string? id) => screenFields.FirstOrDefault(f =>
            Str(f, "FLD_SRC") == slot && (column is not null ? Str(f, "FLD_COLUMN") == column : Str(f, "FLD_ID") == id));
        BField? Planned(string slot, string role) => plan.Fields.FirstOrDefault(f => f.Slot == slot && f.Role == role && !f.Dropped);
        string Label(JsonObject t) => Str(t, "label") ?? Str(t, "role") ?? "?";

        // ── Fields ──
        foreach (var (key, nt) in newFields)
        {
            var slot = Str(nt, "slot")!;
            var role = Str(nt, "role")!;
            var pf = Planned(slot, role);
            if (!oldFields.TryGetValue(key, out var ot))
            {
                var c = new ReviewChange { Id = $"f:{key}", Kind = "add", What = "field", Label = Label(nt), Slot = slot };
                var existing = pf is null ? null : OnScreen(slot, pf.Column, pf.Column is null ? pf.Id : null);
                if (pf is null) { c.Applicable = false; c.Note = "this screen's table has no matching column"; }
                else if (existing is not null && Str(existing, "FLD_FRZ_FLAG") == "Y")
                {
                    // Switched off here earlier (e.g. by a previous review): switch it back on.
                    var fid = Str(existing, "FLD_ID")!;
                    c.Note = "switched back on";
                    c.Apply = (b, uid) => b.Add("UPDATE UI_FIELD SET FLD_FRZ_FLAG = 'N', FLD_UPD_UID = :p_uid, FLD_UPD_DT = SYSDATE WHERE FLD_SCR_ID = :scr AND FLD_SRC = :src AND FLD_ID = :id",
                        new { scr, src = slot, id = fid, p_uid = uid });
                }
                else if (existing is not null) { c.Applicable = false; c.Note = "already on the screen"; }
                else
                {
                    var id = pf.Id;
                    for (var n = 2; fieldIds.Contains(id); n++) id = $"{pf.Id}{n}";
                    pf.Id = id;
                    if (pf.Section is not null && !secIds.Contains(pf.Section))
                    {
                        if (newSections.ContainsKey(pf.Section)) c.NeedsSection = pf.Section;
                        else pf.Section = null;
                    }
                    c.Field = pf;
                    c.Apply = (b, uid) => InsertField(b, scr, pf, uid);
                }
                review.Changes.Add(c);
                continue;
            }
            var props = nt.Select(kv => kv.Key).Union(ot.Select(kv => kv.Key))
                .Where(k => FieldProps.ContainsKey(k) && !JsonNode.DeepEquals(nt[k], ot[k])).ToList();
            if (props.Count == 0) continue;
            var ch = new ReviewChange { Id = $"f:{key}", Kind = "change", What = "field", Label = Label(nt), Slot = slot, Props = props.Select(k => FieldProps[k].Text).ToList() };
            var target = pf is null ? null : OnScreen(slot, pf.Column, pf.Column is null ? pf.Id : null);
            if (pf is null || target is null) { ch.Applicable = false; ch.Note = "this field isn't on the screen"; }
            else
            {
                var values = FieldColumns(pf);
                var cols = props.SelectMany(k => FieldProps[k].Cols).Distinct().ToList();
                var fid = Str(target, "FLD_ID")!;
                ch.Apply = (b, uid) =>
                {
                    var binds = new Dictionary<string, object?>(StringComparer.Ordinal) { ["scr"] = scr, ["src"] = slot, ["id"] = fid, ["p_uid"] = uid };
                    for (var i = 0; i < cols.Count; i++) binds[$"c{i}"] = values[cols[i]];
                    b.Add($"""
                        UPDATE UI_FIELD SET {string.Join(", ", cols.Select((c, i) => $"{c} = :c{i}"))}, FLD_UPD_UID = :p_uid, FLD_UPD_DT = SYSDATE
                         WHERE FLD_SCR_ID = :scr AND FLD_SRC = :src AND FLD_ID = :id
                        """, binds);
                };
            }
            review.Changes.Add(ch);
        }
        foreach (var (key, ot) in oldFields.Where(kv => !newFields.ContainsKey(kv.Key)))
        {
            var slot = Str(ot, "slot")!;
            var c = new ReviewChange { Id = $"f:{key}", Kind = "remove", What = "field", Label = Label(ot), Slot = slot };
            // Found by the old template's column pattern (or, for a calculated one, its id).
            var match = Str(ot, "match");
            var target = screenFields.FirstOrDefault(f => Str(f, "FLD_SRC") == slot && Str(f, "FLD_FRZ_FLAG") != "Y" &&
                (match is null ? Str(f, "FLD_ID") == Str(ot, "role") : Str(f, "FLD_COLUMN") is { } col && match != "$pk" && Regex.IsMatch(col, match)));
            if (target is null) { c.Applicable = false; c.Note = "not on the screen"; }
            else
            {
                var fid = Str(target, "FLD_ID")!;
                c.Note = "switched off on this screen (not deleted)";
                c.Apply = (b, uid) => b.Add("UPDATE UI_FIELD SET FLD_FRZ_FLAG = 'Y', FLD_UPD_UID = :p_uid, FLD_UPD_DT = SYSDATE WHERE FLD_SCR_ID = :scr AND FLD_SRC = :src AND FLD_ID = :id",
                    new { scr, src = slot, id = fid, p_uid = uid });
            }
            review.Changes.Add(c);
        }

        // ── Sections ──
        foreach (var (id, ns) in newSections)
        {
            var title = Str(ns, "title") ?? id;
            if (!oldSections.TryGetValue(id, out var os))
            {
                var c = new ReviewChange { Id = $"s:{id}", Kind = "add", What = "section", Label = title, SectionKind = Str(ns, "kind") ?? "SECTION" };
                var ps = plan.Sections.FirstOrDefault(x => x.OwnId == id);
                if (secIds.Contains(id)) { c.Applicable = false; c.Note = "already on the screen"; }
                else if (ps is null) { c.Applicable = false; c.Note = "its grid's table isn't on this screen"; }
                else c.Apply = (b, uid) => b.Add("""
                    INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_KIND, SEC_PARENT_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_COLLAPSED, SEC_CR_UID)
                    VALUES (:scr, :id, :kind, :parent, :title, :titleAr, :seq, :cols, :src, :collapsed, :p_uid)
                    """, new { scr, id, kind = ps.Kind, parent = ps.Parent, title = ps.Title, titleAr = ps.TitleAr, seq = ps.Seq, cols = ps.Cols, src = ps.Grid, collapsed = ps.Collapsed ? "Y" : "N", p_uid = uid });
                review.Changes.Add(c);
                continue;
            }
            var props = SectionProps.Keys.Where(k => !JsonNode.DeepEquals(ns[k], os[k])).ToList();
            if (props.Count == 0) continue;
            var ch = new ReviewChange { Id = $"s:{id}", Kind = "change", What = "section", Label = title, Props = props.Select(k => SectionProps[k].Text).ToList() };
            if (!secIds.Contains(id)) { ch.Applicable = false; ch.Note = "not on the screen"; }
            else
            {
                var binds = new Dictionary<string, object?>(StringComparer.Ordinal) { ["scr"] = scr, ["id"] = id };
                var sets = new List<string>();
                foreach (var k in props)
                {
                    object? value = k switch
                    {
                        "cols" or "seq" => Num(ns, k),
                        "collapsed" => Bool(ns, k) ? "Y" : "N",
                        _ => Str(ns, k),
                    };
                    binds[$"v{sets.Count}"] = value;
                    sets.Add($"{SectionProps[k].Col} = :v{sets.Count}");
                }
                ch.Apply = (b, uid) =>
                {
                    var bb = new Dictionary<string, object?>(binds) { ["p_uid"] = uid };
                    b.Add($"UPDATE UI_SECTION SET {string.Join(", ", sets)}, SEC_UPD_UID = :p_uid, SEC_UPD_DT = SYSDATE WHERE SEC_SCR_ID = :scr AND SEC_ID = :id", bb);
                };
            }
            review.Changes.Add(ch);
        }
        foreach (var (id, os) in oldSections.Where(kv => !newSections.ContainsKey(kv.Key)))
        {
            var c = new ReviewChange { Id = $"s:{id}", Kind = "remove", What = "section", Label = Str(os, "title") ?? id, SectionKind = Str(os, "kind") };
            var hasFields = await _sql.ExecuteScalarAsync<decimal>(
                "SELECT COUNT(*) FROM UI_FIELD WHERE FLD_SCR_ID = :scr AND FLD_SEC = :id", new { scr, id }, ct) > 0;
            var hasChildren = await _sql.ExecuteScalarAsync<decimal>(
                "SELECT COUNT(*) FROM UI_SECTION WHERE SEC_SCR_ID = :scr AND SEC_PARENT_ID = :id", new { scr, id }, ct) > 0;
            if (!secIds.Contains(id)) { c.Applicable = false; c.Note = "not on the screen"; }
            else if (hasFields || hasChildren) { c.Applicable = false; c.Note = "it still has fields on this screen — move them first"; }
            else c.Apply = (b, _) => b.Add("DELETE FROM UI_SECTION WHERE SEC_SCR_ID = :scr AND SEC_ID = :id", new { scr, id });
            review.Changes.Add(c);
        }

        // ── Buttons ──
        var oldActs = ActionsOf(oldText is null ? null : JsonNode.Parse(oldText)!.AsObject());
        var newActs = ActionsOf(newBody);
        var screenActs = (await Rows("SELECT ACT_ID FROM UI_ACTION WHERE ACT_SCR_ID = :scr", new { scr }, ct))
            .Select(r => Str(r, "ACT_ID")!).ToHashSet(StringComparer.Ordinal);
        foreach (var (actId, na) in newActs)
        {
            var label = Str(na, "label") ?? actId;
            if (!oldActs.TryGetValue(actId, out var oa))
            {
                var c = new ReviewChange { Id = $"a:{actId}", Kind = "add", What = "action", Label = label };
                var planned = plan.Actions.OfType<JsonObject>().FirstOrDefault(x => Str(x, "id") == actId);
                if (screenActs.Contains(actId)) { c.Applicable = false; c.Note = "already on the screen"; }
                else if (planned is null) { c.Applicable = false; c.Note = "it needs fields this screen hasn't got"; }
                else c.Apply = (b, uid) => b.Add("""
                    INSERT INTO UI_ACTION (ACT_SCR_ID, ACT_ID, ACT_LABEL_EN, ACT_LABEL_AR, ACT_ICON, ACT_PLACE, ACT_TYPE, ACT_TARGET,
                                           ACT_PARAMS, ACT_CONFIRM_EN, ACT_ENABLE_RULE, ACT_PERM, ACT_SEQ, ACT_CR_UID)
                    VALUES (:scr, :id, :lbl, :lblAr, :icon, :place, :type, :target, :prm, :confirm, :enable, :perm, :seq, :p_uid)
                    """, new
                {
                    scr, id = actId, lbl = Cut(Str(planned, "label") ?? actId, 60), lblAr = Str(planned, "labelAr"), icon = Str(planned, "icon"),
                    place = Str(planned, "place") ?? "FORM", type = Str(planned, "type"), target = Str(planned, "target"),
                    prm = planned["params"]?.ToJsonString(), confirm = Str(planned, "confirm"), enable = planned["enable"]?.ToJsonString(),
                    perm = Str(planned, "perm") ?? "VIEW", seq = (int?)Num(planned, "seq") ?? 0, p_uid = uid,
                });
                review.Changes.Add(c);
                continue;
            }
            if (JsonNode.DeepEquals(na, oa)) continue;
            var ch = new ReviewChange { Id = $"a:{actId}", Kind = "change", What = "action", Label = label, Props = ["what the button does"] };
            var pl = plan.Actions.OfType<JsonObject>().FirstOrDefault(x => Str(x, "id") == actId);
            if (!screenActs.Contains(actId) || pl is null) { ch.Applicable = false; ch.Note = "not on the screen"; }
            else ch.Apply = (b, uid) => b.Add("""
                UPDATE UI_ACTION SET ACT_LABEL_EN = :lbl, ACT_LABEL_AR = :lblAr, ACT_ICON = :icon, ACT_PLACE = :place, ACT_TYPE = :type,
                       ACT_TARGET = :target, ACT_PARAMS = :prm, ACT_CONFIRM_EN = :confirm, ACT_ENABLE_RULE = :enable, ACT_PERM = :perm,
                       ACT_SEQ = :seq, ACT_UPD_UID = :p_uid, ACT_UPD_DT = SYSDATE
                 WHERE ACT_SCR_ID = :scr AND ACT_ID = :id
                """, new
            {
                scr, id = actId, lbl = Cut(Str(pl, "label") ?? actId, 60), lblAr = Str(pl, "labelAr"), icon = Str(pl, "icon"),
                place = Str(pl, "place") ?? "FORM", type = Str(pl, "type"), target = Str(pl, "target"),
                prm = pl["params"]?.ToJsonString(), confirm = Str(pl, "confirm"), enable = pl["enable"]?.ToJsonString(),
                perm = Str(pl, "perm") ?? "VIEW", seq = (int?)Num(pl, "seq") ?? 0, p_uid = uid,
            });
            review.Changes.Add(ch);
        }
        foreach (var (actId, oa) in oldActs.Where(kv => !newActs.ContainsKey(kv.Key)))
        {
            var c = new ReviewChange { Id = $"a:{actId}", Kind = "remove", What = "action", Label = Str(oa, "label") ?? actId };
            if (!screenActs.Contains(actId)) { c.Applicable = false; c.Note = "not on the screen"; }
            else { c.Note = "the button is removed from this screen"; c.Apply = (b, _) => b.Add("DELETE FROM UI_ACTION WHERE ACT_SCR_ID = :scr AND ACT_ID = :id", new { scr, id = actId }); }
            review.Changes.Add(c);
        }

        // ── Behaviours: one item, the template's set resolved for this screen ──
        var oldB = BehavioursOf(oldText is null ? null : JsonNode.Parse(oldText)!.AsObject(), all);
        var newB = BehavioursOf(newBody, all);
        if (!JsonNode.DeepEquals(oldB, newB))
        {
            var types = plan.Behaviours.Select(b => Str(b, "type")).Where(t => t is not null).Select(t => t switch
            {
                "lineValues" => "line calculation", "tax" => "tax", "reference" => "reference document", _ => t!,
            }).Distinct().ToList();
            var json = plan.Behaviours.Count > 0 ? plan.Behaviours.ToJsonString() : null;
            review.Changes.Add(new ReviewChange
            {
                Id = "b:behaviours", Kind = "change", What = "behaviours", Label = "Behaviours", Props = types.Count > 0 ? types : ["switched off"],
                Note = "replaces this screen's behaviours",
                Apply = (b, uid) => b.Add("UPDATE UI_SCREEN SET SCR_BEHAVIOURS = :json, SCR_UPD_UID = :p_uid, SCR_UPD_DT = SYSDATE WHERE SCR_ID = :scr",
                    new { json, p_uid = uid, scr }),
            });
        }

        var versions = await Rows("""
            SELECT TV_VERSION, TV_NOTE, TV_CR_UID, TV_CR_DT FROM UI_TEMPLATE_VERSION
             WHERE TV_TPL_ID = :tplId AND TV_VERSION > :fromVer ORDER BY TV_VERSION
            """, new { tplId, fromVer = from }, ct);
        review.Public = new
        {
            templateId = tplId, templateName = Str(tpl, "TPL_NAME_EN"), screenVersion = from, templateVersion = current,
            upToDate = from >= current, baselineMissing = from > 0 && oldText is null,
            versions,
            changes = review.Changes.Select(c => new { c.Id, c.Kind, c.What, c.Label, c.Slot, c.Props, c.Applicable, c.Note }),
        };
        return review;
    }

    /// <summary>A template body's buttons, by id.</summary>
    private static Dictionary<string, JsonObject> ActionsOf(JsonObject? body)
    {
        var map = new Dictionary<string, JsonObject>(StringComparer.Ordinal);
        foreach (var a in Arr(body, "actions").OfType<JsonObject>())
            if (Str(a, "id") is { } id) map[id] = a;
        return map;
    }

    /// <summary>A template body's behaviours with its grid templates' ones (under their slot) — compared as a whole.</summary>
    private static JsonArray BehavioursOf(JsonObject? body, Dictionary<string, TplRow> all)
    {
        var list = new JsonArray();
        if (body is null) return list;
        foreach (var b in Arr(body, "behaviours")) list.Add(new JsonObject { ["slot"] = null, ["b"] = b.DeepClone() });
        foreach (var (slot, g) in Obj(body, "grids"))
            if (all.TryGetValue(g?.GetValue<string>() ?? "", out var gt))
                foreach (var b in Arr(JsonNode.Parse(gt.Body)!.AsObject(), "behaviours")) list.Add(new JsonObject { ["slot"] = slot, ["b"] = b.DeepClone() });
        return list;
    }

    /// <summary>A template body's fields (by "slot.role") and sections (by id), with grid templates folded in under their slot.</summary>
    private static (Dictionary<string, JsonObject> Fields, Dictionary<string, JsonObject> Sections) Flatten(JsonObject body, Dictionary<string, TplRow> all)
    {
        var fields = new Dictionary<string, JsonObject>(StringComparer.Ordinal);
        var sections = new Dictionary<string, JsonObject>(StringComparer.Ordinal);
        void Add(JsonObject part, Dictionary<string, string> alias)
        {
            foreach (var f in Arr(part, "fields").OfType<JsonObject>())
            {
                var copy = f.DeepClone().AsObject();
                var slot = Str(f, "slot") ?? "main";
                copy["slot"] = alias.GetValueOrDefault(slot, slot);
                fields[$"{copy["slot"]}.{Str(f, "role")}"] = copy;
            }
            foreach (var s in Arr(part, "sections").OfType<JsonObject>())
                if (Str(s, "id") is { } id) sections[id] = s;
        }
        Add(body, new());
        foreach (var (slot, g) in Obj(body, "grids"))
            if (all.TryGetValue(g?.GetValue<string>() ?? "", out var gt))
            {
                var gb = JsonNode.Parse(gt.Body)!.AsObject();
                Add(gb, new() { [Str(Arr(gb, "slots").First(), "id")!] = slot });
            }
        return (fields, sections);
    }

    /// <summary>A NUMBER column read through Dapper's dynamic rows: decimal, or int / short / long for small precisions.</summary>
    private static decimal? Dec(object? o) => o switch
    {
        null => null, decimal d => d, int i => i, short sh => sh, long l => l, double db => (decimal)db, _ => null,
    };

    private static string? Str(Dictionary<string, object?> row, string col) =>
        row.GetValueOrDefault(col) switch { null => null, string s => s, decimal d => d.ToString(CultureInfo.InvariantCulture), var o => o.ToString() };
}
