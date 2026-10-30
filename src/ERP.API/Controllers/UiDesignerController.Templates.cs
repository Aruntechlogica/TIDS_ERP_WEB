using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Dapper;
using ERP.API.Metadata;
using Microsoft.AspNetCore.Mvc;

namespace ERP.API.Controllers;

/// <summary>
/// Screen Builder, Phase 1 — new screens from templates (db/ui/23_UI_TEMPLATE.sql; the built-in
/// templates and their JSON layout are in db/ui/seed/templates.sql).
///
/// "plan" matches the template's roles to the columns of the tables the admin picked and returns
/// what would be built; the wizard lets the admin change any match or extra column and asks
/// again. "create" builds the same plan and writes it as DRAFT rows — nothing is live until the
/// screen is published, exactly as with a hand-made screen.
/// </summary>
public sealed partial class UiDesignerController
{
    public sealed record TemplateRequest(
        string TemplateId,
        Dictionary<string, string>? Tables,        // slot → table
        string? TargetScreen,                      // GRID: the screen that gets the grid
        string? SlotId,                            // GRID: the new grid's source id
        Dictionary<string, string?>? Map,          // "slot.role" → column ("" = leave the role out)
        Dictionary<string, ExtraChoice>? Extras,   // "slot.COLUMN" → what to do with it
        Dictionary<string, string>? Links,         // slot → "LINE_COL=PARENT_COL,…"
        string? ScreenId, string? Title, string? MenuId, string? TxnCode);

    public sealed record ExtraChoice(string Mode, string? Value);   // show | skip | fixed

    [GeneratedRegex("^[a-z][A-Za-z0-9]*$")]
    private static partial Regex SourceIdRx();

    [GeneratedRegex(@"@(?:([a-z][A-Za-z0-9]*)\.)?([a-z][A-Za-z0-9]*)")]
    private static partial Regex RoleRefRx();

    /// <summary>Column-name endings that point at a well-known master, when the table declares no foreign key.</summary>
    private static readonly (string Suffix, string Lookup)[] SuffixLookups =
    [
        ("_SUPP_CODE", "doc_supplier"), ("_CUST_CODE", "doc_customer"), ("_CURR_CODE", "doc_currency"),
        ("_LOCN_CODE", "doc_user_location"), ("_DIVN_CODE", "doc_division"), ("_SM_CODE", "doc_salesman"),
        ("_RES_CODE", "doc_reason"), ("_TERM_CODE", "doc_active_term"), ("_MAIN_ACNT_CODE", "doc_main_account"),
        ("_COU_CODE", "country_coucode"), ("_UOM_CODE", "uom_uomcode"), ("_EXP_CODE", "doc_expense"),
        // Dependent lists: their params (the City's country, the Area's city and country) are wired to sibling fields below.
        ("_CIT_CODE", "city_citcode_citcoucode"), ("_ARE_CODE", "area_arecode_arecoucode_arecitcode"),
    ];

    /// <summary>The active templates, each with every table slot it asks for (a TRANSACTION's grids included).</summary>
    [HttpGet("templates")]
    public async Task<IActionResult> TemplateList(CancellationToken ct)
    {
        var byId = await TemplatesAsync(ct);
        // Hidden templates stay out of the wizard (screens built from one can still review it).
        var rows = byId.Values.Where(r => r.FrozenYn != "Y").OrderBy(r => r.Seq).ThenBy(r => r.Id, StringComparer.Ordinal).ToList();
        return Ok(rows.Select(r =>
        {
            var body = JsonNode.Parse(r.Body)!.AsObject();
            var slots = new List<object>();
            foreach (var s in Arr(body, "slots"))
                slots.Add(new { id = Str(s, "id"), label = Str(s, "label"), hint = Str(s, "hint"), role = r.Layout == "GRID" || Str(s, "role") == "LINE" ? "LINE" : "MAIN" });
            foreach (var (slot, grid) in Obj(body, "grids"))
            {
                var g = byId.GetValueOrDefault(grid?.GetValue<string>() ?? "");
                var gs = g is null ? null : Arr(JsonNode.Parse(g.Body)!.AsObject(), "slots").FirstOrDefault();
                slots.Add(new { id = slot, label = gs is null ? slot : Str(gs, "label"), hint = gs is null ? null : Str(gs, "hint"), role = "LINE" });
            }
            return new
            {
                id = r.Id, layout = r.Layout, name = r.NameEn, nameAr = r.NameAr, description = r.DescEn, icon = r.Icon,
                version = r.Version, builtIn = r.SystemYn == "Y", slots,
                // A PANEL has no slots: its block is dropped onto a screen that already exists, and the
                // designer (not the wizard) reads its body to suggest what each row totals.
                panel = r.Layout == "PANEL" ? body : null,
            };
        }));
    }

    /// <summary>
    /// Any table's or view's columns and roughly how many rows it has — for the lookup wizard, which
    /// picks the speed settings (cached whole / searched as you type) from the size.
    /// </summary>
    [HttpGet("tables/{table}/columns")]
    public async Task<IActionResult> TableColumns(string table, CancellationToken ct)
    {
        table = (table ?? "").Trim().ToUpperInvariant();
        if (!IdentRx().IsMatch(table)) return BadRequest(new { message = "Not a table name." });
        var meta = await TableMetaAsync(table, ct);
        if (meta is null) return NotFound(new { message = $"{table} does not exist in this schema." });
        // Statistics for a table; a view (or a table never analysed) is counted, but only up to 5,001 rows.
        // The name is safe to put in the SQL: it matched IdentRx and exists in the data dictionary.
        var rows = await _sql.ExecuteScalarAsync<decimal?>("SELECT NUM_ROWS FROM USER_TABLES WHERE TABLE_NAME = :tbl", new { tbl = table }, ct)
                   ?? await _sql.ExecuteScalarAsync<decimal>($"SELECT COUNT(*) FROM (SELECT 1 FROM {table} WHERE ROWNUM <= 5001)", ct: ct);
        return Ok(new
        {
            table, rows, pk = meta.Pk,
            columns = meta.Cols.Select(c => new { name = c.Name, dataType = c.DataType, charLength = c.CharLength, nullable = c.NullableYn == "Y" }),
            // Whole foreign keys (a composite one keeps its column order) — the designer wires dependent lists from them.
            fks = meta.Fks.GroupBy(f => f.ConstraintName).Select(g => new
            {
                columns = g.Select(f => f.ColumnName).ToList(), refTable = g.First().RefTable, refColumns = g.Select(f => f.RefColumn).ToList(),
            }),
        });
    }

    /// <summary>
    /// Stored procedures a button can run (Actions tab). Standalone procedures and the procedures
    /// inside packages, named the way UI_ACTION.ACT_TARGET wants them: PROC_X or PKG.PROC_X.
    /// </summary>
    [HttpGet("procedures")]
    public async Task<IActionResult> ProcedureList([FromQuery] string? q, CancellationToken ct) =>
        Ok(await Rows("""
            SELECT OBJECT_NAME || NVL2(PROCEDURE_NAME, '.' || PROCEDURE_NAME, '') AS NAME, OBJECT_TYPE AS KIND
              FROM USER_PROCEDURES
             WHERE OBJECT_TYPE IN ('PROCEDURE', 'PACKAGE')
               AND (OBJECT_TYPE = 'PROCEDURE' OR PROCEDURE_NAME IS NOT NULL)
               AND OBJECT_NAME || NVL2(PROCEDURE_NAME, '.' || PROCEDURE_NAME, '') LIKE :q
             ORDER BY NAME FETCH FIRST 40 ROWS ONLY
            """, new { q = $"%{(q ?? "").Trim().ToUpperInvariant()}%" }, ct));

    /// <summary>One procedure's parameters, so the Actions tab can ask what each should be filled with.</summary>
    [HttpGet("procedures/{name}/arguments")]
    public async Task<IActionResult> ProcedureArguments(string name, CancellationToken ct)
    {
        var parts = (name ?? "").Trim().ToUpperInvariant().Split('.');
        if (parts.Length > 2 || parts.Any(p => !IdentRx().IsMatch(p))) return BadRequest(new { message = "Not a procedure name." });
        var (pkg, proc) = parts.Length == 2 ? (parts[0], parts[1]) : (null, parts[0]);
        var args = await Rows("""
            SELECT ARGUMENT_NAME AS NAME, DATA_TYPE AS DATATYPE, IN_OUT AS INOUT, POSITION
              FROM USER_ARGUMENTS
             WHERE OBJECT_NAME = :proc AND (:pkg IS NULL AND PACKAGE_NAME IS NULL OR PACKAGE_NAME = :pkg)
               AND ARGUMENT_NAME IS NOT NULL
             ORDER BY POSITION
            """, new { proc, pkg }, ct);
        return Ok(new { name = parts.Length == 2 ? $"{pkg}.{proc}" : proc, arguments = args });
    }

    /// <summary>What the template would build from these tables: matched roles, keys, links, the other columns.</summary>
    [HttpPost("templates/plan")]
    public async Task<IActionResult> TemplatePlan([FromBody] TemplateRequest req, CancellationToken ct)
    {
        var plan = await BuildPlanAsync(req, ct);
        if (plan.Fatal is not null) return BadRequest(new { message = plan.Fatal });
        return Ok(new
        {
            template = new { plan.TemplateId, plan.Layout, plan.TemplateName, plan.TemplateVersion },
            slots = plan.Slots.Select(s => new
            {
                s.Id, s.Label, s.Hint, s.Role, s.Table, s.KeyGen, pk = s.Pk, s.CompCol, s.Link,
                linkCandidates = s.Role == "LINE" ? s.Cols.Select(c => c.Name).ToList() : null,
                parentPk = s.ParentPk,
                columns = s.Cols.Select(c => c.Name).ToList(),
            }),
            fields = plan.Fields.Where(f => f.Origin != "extra").Select(f => new
            {
                f.Slot, f.Role, f.Id, f.Column, f.Label, f.Widget, f.Section, f.Origin, f.Required, f.ReadOnly, f.Hidden,
                calculated = f.Calc is not null, f.Lookup, active = !f.Dropped, f.Note, f.Matchable,
            }),
            extras = plan.Extras.Select(e => new { e.Slot, e.Column, e.Label, e.Widget, e.Mode, e.Value, e.MustHave, e.DataType }),
            sections = plan.Sections.Select(s => new { s.Id, s.Kind, s.Title, s.Parent, s.Grid }),
            plan.Errors,
            plan.Warnings,
            suggestedId = plan.SuggestedId,
            suggestedTitle = plan.SuggestedTitle,
            needsTxnCode = plan.TxnFilterColumn is not null,
        });
    }

    /// <summary>Build the plan and write it as draft rows: a new screen, or (GRID) a new grid on an existing screen.</summary>
    [HttpPost("templates/create")]
    public async Task<IActionResult> TemplateCreate([FromBody] TemplateRequest req, CancellationToken ct)
    {
        var plan = await BuildPlanAsync(req, ct);
        if (plan.Fatal is not null) return BadRequest(new { message = plan.Fatal });
        if (plan.Errors.Count > 0) return BadRequest(new { message = plan.Errors[0], errors = plan.Errors });

        var grid = plan.Layout == "GRID";
        var scr = grid ? plan.TargetScreen! : (req.ScreenId ?? "").Trim();
        if (!grid)
        {
            if (!ScreenIdRx().IsMatch(scr) || scr.Length > 40) return BadRequest(new { message = "Screen id: lower-case letters, digits and _ (e.g. sales_order)." });
            if (await _sql.ExecuteScalarAsync<decimal>("SELECT COUNT(*) FROM UI_SCREEN WHERE SCR_ID = :scr", new { scr }, ct) > 0)
                return Conflict(new { message = $"Screen '{scr}' already exists." });
        }
        var txn = (req.TxnCode ?? "").Trim().ToUpperInvariant();
        if (txn.Length > 0 && !Regex.IsMatch(txn, "^[A-Z0-9_]{1,12}$")) return BadRequest(new { message = "Transaction code: letters and digits only (e.g. LPO)." });
        var menuId = (req.MenuId ?? "").Trim();

        var uid = Uid();
        // One round trip for the whole screen (~45 rows): the database is ~70 ms away. One block is also all-or-nothing.
        var batch = new SqlBatch();
        if (!grid)
        {
            var title = string.IsNullOrWhiteSpace(req.Title) ? plan.SuggestedTitle : req.Title.Trim();
            batch.Add("""
                INSERT INTO UI_SCREEN (SCR_ID, SCR_KIND, SCR_TITLE_EN, SCR_SUBTITLE_EN, SCR_ICON, SCR_HOOK, SCR_DISPLAY_FLD, SCR_PAGE_SIZE,
                                       SCR_TEMPLATE_ID, SCR_TEMPLATE_VER, SCR_BEHAVIOURS, SCR_CR_UID)
                VALUES (:scr, :kind, :title, :sub, :icon, :hook, :headline, 30, :tpl, :ver, :behaviours, :p_uid)
                """, new
            {
                scr, kind = plan.Kind, title = Cut(title, 100), icon = plan.Icon, hook = plan.Hook, headline = plan.Headline,
                sub = Cut($"Built from the {plan.TemplateName} template ({string.Join(", ", plan.Slots.Select(s => s.Table))}).", 250),
                tpl = plan.TemplateId, ver = plan.TemplateVersion, behaviours = plan.Behaviours.Count > 0 ? plan.Behaviours.ToJsonString() : null, p_uid = uid,
            });
        }
        else if (plan.Behaviours.Count > 0)
        {
            // A grid added to an existing screen brings its behaviours (its line calculation, its tax) along.
            var existing = await _sql.ExecuteScalarAsync<string>("SELECT SCR_BEHAVIOURS FROM UI_SCREEN WHERE SCR_ID = :scr", new { scr }, ct);
            var merged = (existing is null ? null : JsonNode.Parse(existing) as JsonArray) ?? [];
            foreach (var b in plan.Behaviours) merged.Add(b!.DeepClone());
            batch.Add("UPDATE UI_SCREEN SET SCR_BEHAVIOURS = :behaviours, SCR_UPD_UID = :p_uid, SCR_UPD_DT = SYSDATE WHERE SCR_ID = :scr",
                new { behaviours = merged.ToJsonString(), p_uid = uid, scr });
        }

        // A grid added to a screen without its own hook gets the template's line calculation.
        if (grid && plan.Hook is not null)
            batch.Add("UPDATE UI_SCREEN SET SCR_HOOK = :hook, SCR_UPD_UID = :p_uid, SCR_UPD_DT = SYSDATE WHERE SCR_ID = :scr AND SCR_HOOK IS NULL",
                new { hook = plan.Hook, scr, p_uid = uid });

        var srcSeq = grid ? await _sql.ExecuteScalarAsync<decimal>("SELECT NVL(MAX(SRC_SEQ), 0) FROM UI_SOURCE WHERE SRC_SCR_ID = :scr", new { scr }, ct) : 0;
        foreach (var s in plan.Slots)
        {
            srcSeq += 10;
            var keyField = s.Pk.Count == 1 ? plan.Fields.FirstOrDefault(f => f.Slot == s.Id && f.Column == s.Pk[0] && !f.Dropped)?.Id : null;
            string? filter = s.Role == "MAIN" && plan.TxnFilterColumn is { } tc
                ? new JsonArray(new JsonObject { ["col"] = tc, ["op"] = "=", ["menu"] = "txnCode" }).ToJsonString() : null;
            batch.Add("""
                INSERT INTO UI_SOURCE (SRC_SCR_ID, SRC_ID, SRC_ROLE, SRC_SEQ, SRC_TABLE, SRC_KEY_COLS, SRC_KEY_GEN, SRC_PARENT_SRC, SRC_LINK_COLS,
                                       SRC_COMP_COL, SRC_FILTER, SRC_ORDER_BY, SRC_MIN_ROWS, SRC_CR_UID)
                VALUES (:scr, :id, :role, :seq, :tbl, :keys, :keyGen, :parent, :link, :comp, :filter, :orderBy, :minRows, :p_uid)
                """, new
            {
                scr, id = s.Id, role = s.Role, seq = srcSeq, tbl = s.Table, keys = string.Join(",", s.Pk), keyGen = s.KeyGen,
                parent = s.Role == "LINE" ? "main" : null, link = s.Role == "LINE" ? s.Link : null, comp = s.CompCol, filter,
                orderBy = keyField is null ? null : s.Role == "MAIN" && plan.Kind == "DOCUMENT" ? $"{keyField} desc" : s.Role == "LINE" ? keyField : null,
                minRows = s.Role == "LINE" && !grid ? (int?)1 : null, p_uid = uid,
            });
        }

        // Tabs first: a section's SEC_PARENT_ID must already exist.
        foreach (var sec in plan.Sections.OrderBy(x => x.Kind == "TAB" ? 0 : 1))
            batch.Add("""
                INSERT INTO UI_SECTION (SEC_SCR_ID, SEC_ID, SEC_KIND, SEC_PARENT_ID, SEC_TITLE_EN, SEC_TITLE_AR, SEC_SEQ, SEC_COLS, SEC_SRC, SEC_COLLAPSED, SEC_CR_UID)
                VALUES (:scr, :id, :kind, :parent, :title, :titleAr, :seq, :cols, :src, :collapsed, :p_uid)
                """, new
            {
                scr, id = sec.Id, kind = sec.Kind, parent = sec.Parent, title = sec.Title, titleAr = sec.TitleAr, seq = sec.Seq, cols = sec.Cols,
                src = sec.Grid, collapsed = sec.Collapsed ? "Y" : "N", p_uid = uid,
            });

        foreach (var f in plan.Fields.Where(f => !f.Dropped)) InsertField(batch, scr, f, uid);

        foreach (var act in plan.Actions.OfType<JsonObject>())
            batch.Add("""
                INSERT INTO UI_ACTION (ACT_SCR_ID, ACT_ID, ACT_LABEL_EN, ACT_LABEL_AR, ACT_ICON, ACT_PLACE, ACT_TYPE, ACT_TARGET,
                                       ACT_PARAMS, ACT_CONFIRM_EN, ACT_ENABLE_RULE, ACT_PERM, ACT_SEQ, ACT_CR_UID)
                VALUES (:scr, :id, :lbl, :lblAr, :icon, :place, :type, :target, :prm, :confirm, :enable, :perm, :seq, :p_uid)
                """, new
            {
                scr, id = Str(act, "id"), lbl = Cut(Str(act, "label") ?? Str(act, "id")!, 60), lblAr = Str(act, "labelAr"),
                icon = Str(act, "icon"), place = Str(act, "place") ?? "FORM", type = Str(act, "type"), target = Str(act, "target"),
                prm = act["params"]?.ToJsonString(), confirm = Str(act, "confirm"), enable = act["enable"]?.ToJsonString(),
                perm = Str(act, "perm") ?? "VIEW", seq = (int?)Num(act, "seq") ?? 0, p_uid = uid,
            });

        if (!grid && menuId.Length > 0)
            batch.Add("""
                MERGE INTO UI_MENU_SCREEN t USING DUAL ON (t.MS_MENU_ID = :menu)
                 WHEN MATCHED THEN UPDATE SET t.MS_SCR_ID = :scr, t.MS_PARAMS = :params, t.MS_ACTIVE = 'Y', t.MS_UPD_UID = :p_uid, t.MS_UPD_DT = SYSDATE
                 WHEN NOT MATCHED THEN INSERT (MS_MENU_ID, MS_SCR_ID, MS_PARAMS, MS_CR_UID) VALUES (:menu, :scr, :params, :p_uid)
                """, new { menu = menuId, scr, @params = txn.Length > 0 ? new JsonObject { ["txnCode"] = txn }.ToJsonString() : null, p_uid = uid });

        var (block, binds) = batch.Build();
        try { await _sql.ExecuteAsync(block, binds, ct); }
        catch (Exception ex) when (ex.GetType().FullName == "Oracle.ManagedDataAccess.Client.OracleException")
        {
            return BadRequest(new { message = Friendly(ex.Message) });
        }
        return Ok(new { screenId = scr });
    }

    // ── The plan ────────────────────────────────────────────────────────────

    private async Task<BPlan> BuildPlanAsync(TemplateRequest req, CancellationToken ct)
    {
        var plan = new BPlan();
        var tplId = (req.TemplateId ?? "").Trim();
        var all = await TemplatesAsync(ct);
        if (!all.TryGetValue(tplId, out var tpl)) { plan.Fatal = $"Template '{tplId}' does not exist."; return plan; }
        if (tpl.Layout == "PANEL")
        {
            // A panel brings no table, so there is nothing to plan: it is added to a screen that already exists.
            plan.Fatal = $"'{tpl.NameEn}' is added to a screen you already have, from the Screen Designer — not from the New screen wizard.";
            return plan;
        }
        plan.TemplateId = tpl.Id;
        plan.TemplateName = tpl.NameEn;
        plan.TemplateVersion = tpl.Version;
        plan.Layout = tpl.Layout;
        var body = JsonNode.Parse(tpl.Body)!.AsObject();
        plan.Kind = Str(body, "kind") ?? "MASTER";
        plan.Hook = Str(body, "hook");
        plan.Icon = Str(body, "icon");
        var grid = tpl.Layout == "GRID";

        // Template parts: its own, then each grid template it reuses under that grid's slot id.
        // alias: a grid template's own slot id → the slot id it gets in this screen.
        var parts = new List<(JsonObject Body, Dictionary<string, string> Alias, string? GridSlot)>();
        if (grid)
        {
            var slotId = string.IsNullOrWhiteSpace(req.SlotId) ? "items" : req.SlotId.Trim();
            var own = Str(Arr(body, "slots").First(), "id")!;
            parts.Add((body, new Dictionary<string, string> { [own] = slotId }, slotId));
        }
        else
        {
            parts.Add((body, new Dictionary<string, string>(), null));
            foreach (var (slot, g) in Obj(body, "grids"))
            {
                if (!all.TryGetValue(g?.GetValue<string>() ?? "", out var gt)) { plan.Fatal = $"Template '{tplId}' uses a missing grid template."; return plan; }
                var gb = JsonNode.Parse(gt.Body)!.AsObject();
                parts.Add((gb, new Dictionary<string, string> { [Str(Arr(gb, "slots").First(), "id")!] = slot }, slot));
            }
        }

        // ── Target screen (GRID): its main source and fields ──
        var targetFields = new Dictionary<string, string>(StringComparer.Ordinal);   // column → field id (main)
        var takenIds = new HashSet<string>(StringComparer.Ordinal);
        var takenSections = new HashSet<string>(StringComparer.Ordinal);
        (string Table, List<string> Pk)? targetMain = null;
        if (grid)
        {
            var target = (req.TargetScreen ?? "").Trim();
            plan.TargetScreen = target;
            var src = (await _sql.QueryAsync<(string Table, string Keys)>(
                "SELECT SRC_TABLE, SRC_KEY_COLS FROM UI_SOURCE WHERE SRC_SCR_ID = :target AND SRC_ROLE = 'MAIN'", new { target }, ct)).FirstOrDefault();
            if (src.Table is null) { plan.Fatal = target.Length == 0 ? "Pick the screen that gets the grid." : $"Screen '{target}' does not exist."; return plan; }
            targetMain = (src.Table, src.Keys.Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries).ToList());
            foreach (var (id, col, s) in await _sql.QueryAsync<(string Id, string? Col, string Src)>(
                         "SELECT FLD_ID, FLD_COLUMN, FLD_SRC FROM UI_FIELD WHERE FLD_SCR_ID = :target", new { target }, ct))
            {
                takenIds.Add(id);
                if (s == "main" && col is not null) targetFields.TryAdd(col, id);
            }
            takenSections.UnionWith(await _sql.QueryAsync<string>("SELECT SEC_ID FROM UI_SECTION WHERE SEC_SCR_ID = :target", new { target }, ct));
            var sid = parts[0].GridSlot!;
            if (!SourceIdRx().IsMatch(sid) || sid.Length > 30) plan.Errors.Add("Grid id: a letter, then letters and digits (e.g. items, expenses).");
            else if (await _sql.ExecuteScalarAsync<decimal>("SELECT COUNT(*) FROM UI_SOURCE WHERE SRC_SCR_ID = :target AND SRC_ID = :sid", new { target, sid }, ct) > 0)
                plan.Errors.Add($"Screen '{target}' already has a grid called '{sid}' — pick another grid id.");
        }

        var lookups = (await _sql.QueryAsync<string>("SELECT LKP_ID FROM UI_LOOKUP WHERE LKP_FRZ_FLAG = 'N'", ct: ct)).ToHashSet(StringComparer.Ordinal);

        // ── Slots: the picked tables, their keys, company column and (for grids) the link to the header ──
        foreach (var (pb, alias, gridSlot) in parts)
            foreach (var s in Arr(pb, "slots"))
            {
                var id = alias.GetValueOrDefault(Str(s, "id")!, Str(s, "id")!);
                var slot = new BSlot { Id = id, Label = Str(s, "label") ?? id, Hint = Str(s, "hint"), Role = gridSlot is not null || Str(s, "role") == "LINE" ? "LINE" : "MAIN" };
                plan.Slots.Add(slot);
                var table = req.Tables?.GetValueOrDefault(id)?.Trim().ToUpperInvariant();
                if (string.IsNullOrEmpty(table)) { plan.Errors.Add($"Pick the {slot.Label.ToLowerInvariant()}."); continue; }
                if (!IdentRx().IsMatch(table)) { plan.Errors.Add($"'{table}' is not a table name."); continue; }
                slot.Table = table;
                var meta = await TableMetaAsync(table, ct);
                if (meta is null) { plan.Errors.Add($"{table} does not exist in this schema."); slot.Table = null; continue; }
                slot.Cols = meta.Cols;
                slot.Info = slot.Cols.ToDictionary(c => c.Name, c => new UiColumnInfo(c.DataType, c.CharLength, null, null, c.NullableYn == "Y", c.DefaultLength > 0));
                slot.Pk = meta.Pk;
                var seqName = $"SEQ_{table}";
                var surrogate = slot.Pk.Count == 1 && slot.Info[slot.Pk[0]].Kind == "number" && Regex.IsMatch(slot.Pk[0], "_(SYS_)?ID$");
                slot.KeyGen = slot.Pk.Count != 1 || slot.Info[slot.Pk[0]].Kind != "number" ? "NONE" : meta.HasSeq ? $"SEQ:{seqName}" : surrogate ? "MAX+1" : "NONE";
                slot.CompCol = slot.Cols.FirstOrDefault(c => c.Name.EndsWith("_COMP_CODE", StringComparison.Ordinal))?.Name;
                slot.Fks = meta.Fks;
                slot.YnCols = meta.YnCols;
            }

        var main = plan.Slots.FirstOrDefault(s => s.Role == "MAIN");
        foreach (var s in plan.Slots.Where(s => s.Role == "LINE" && s.Table is not null))
        {
            string? parentTable = null;
            var parentPk = new List<string>();
            if (main is { Table: not null }) (parentTable, parentPk) = (main.Table, main.Pk);
            else if (targetMain is { } tm) (parentTable, parentPk) = (tm.Table, tm.Pk);
            s.ParentPk = parentPk;
            if (parentTable is null) continue;
            if (req.Links?.GetValueOrDefault(s.Id) is { Length: > 0 } given)
            {
                var pairs = given.Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries).Select(p => p.Split('=', 2)).ToList();
                if (pairs.All(p => p.Length == 2 && s.Info.ContainsKey(p[0].ToUpperInvariant()) && parentPk.Contains(p[1].ToUpperInvariant())))
                    s.Link = string.Join(",", pairs.Select(p => $"{p[0].ToUpperInvariant()}={p[1].ToUpperInvariant()}"));
                else plan.Errors.Add($"{s.Table}: the link must pair its columns with the header's key ({string.Join(", ", parentPk)}).");
            }
            else
            {
                // A foreign key to the header, else a column named after the header's key (PI_PH_SYS_ID → PH_SYS_ID).
                var fk = s.Fks.Where(f => f.RefTable == parentTable).ToList();
                if (fk.Count > 0 && parentPk.All(p => fk.Any(f => f.RefColumn == p)))
                    s.Link = string.Join(",", parentPk.Select(p => $"{fk.First(f => f.RefColumn == p).ColumnName}={p}"));
                else
                {
                    var guess = parentPk.Select(p => (p, col: s.Cols.FirstOrDefault(c => c.Name == p || c.Name.EndsWith("_" + p, StringComparison.Ordinal))?.Name)).ToList();
                    if (guess.All(g => g.col is not null)) s.Link = string.Join(",", guess.Select(g => $"{g.col}={g.p}"));
                }
            }
            if (s.Link is null && !plan.Errors.Any(e => e.StartsWith(s.Table!, StringComparison.Ordinal)))
                plan.Errors.Add($"Choose which column of {s.Table} holds the header's {string.Join(", ", parentPk)}.");
        }
        if (plan.Fatal is not null) return plan;

        // ── Template fields: find each role's column ──
        var seqBySlot = plan.Slots.ToDictionary(s => s.Id, _ => 0);
        var used = plan.Slots.ToDictionary(s => s.Id, _ => new HashSet<string>(StringComparer.Ordinal));
        var listSeq = 0;
        foreach (var (pb, alias, _) in parts)
            foreach (var t in Arr(pb, "fields"))
            {
                var slotId = alias.GetValueOrDefault(Str(t, "slot")!, Str(t, "slot")!);
                var s = plan.Slots.FirstOrDefault(x => x.Id == slotId);
                if (s is null) continue;
                var role = Str(t, "role")!;
                var match = Str(t, "match");
                var f = new BField
                {
                    Slot = slotId, Role = role, Template = t, Origin = "role", Matchable = match is not null,
                    Label = Str(t, "label") ?? role, LabelAr = Str(t, "labelAr"), Widget = Str(t, "widget") ?? "text",
                    Section = s.Role == "LINE" ? null : Str(t, "section"), ReadOnly = Str(t, "readonly") ?? "N",
                    Hidden = Bool(t, "hidden"), Min = Num(t, "min"), Max = Num(t, "max"), Width = (int?)Num(t, "width"),
                    Options = t["options"]?.ToJsonString(), Placeholder = Str(t, "placeholder"), Help = Str(t, "help"), Upper = Bool(t, "upper"),
                    FlagValues = Str(t, "flagValues"), Virtual = Bool(t, "virtual"),
                    Total = Bool(t, "total"), ListLabel = Str(t, "listLabel"), ListKind = Str(t, "listKind"),
                    Secondary = Bool(t, "listSecondary"), Search = Bool(t, "search"), Headline = Bool(t, "headline"),
                };
                seqBySlot[slotId] = t["seq"] is not null ? seqBySlot[slotId] : seqBySlot[slotId] + 10;
                f.Seq = (int?)Num(t, "seq") ?? seqBySlot[slotId];
                if (Bool(t, "list")) f.ListSeq = ++listSeq;
                plan.Fields.Add(f);
                if (s.Table is null) { f.Dropped = true; continue; }
                if (match is null) continue;   // calculated

                string? col;
                if (req.Map is not null && req.Map.TryGetValue($"{slotId}.{role}", out var chosen))
                {
                    col = string.IsNullOrWhiteSpace(chosen) ? null : chosen.Trim().ToUpperInvariant();
                    if (col is not null && !s.Info.ContainsKey(col)) { plan.Errors.Add($"{s.Table} has no column {col}."); col = null; }
                    if (col is not null && used[slotId].Contains(col)) { plan.Errors.Add($"{col} is used twice."); col = null; }
                }
                else if (match == "$pk") col = s.Pk.FirstOrDefault(p => !used[slotId].Contains(p));
                else col = s.Cols.FirstOrDefault(c => !used[slotId].Contains(c.Name) && Regex.IsMatch(c.Name, match))?.Name;
                if (col is null) { f.Dropped = true; f.Note = "No matching column — left out."; continue; }
                used[slotId].Add(col);
                f.Column = col;
            }

        // ── Keys and links nobody mapped: hidden when the server fills them, otherwise typed on create ──
        foreach (var s in plan.Slots.Where(s => s.Table is not null))
        {
            var links = LinkCols(s);
            foreach (var k in s.Pk.Concat(links).Distinct())
            {
                if (used[s.Id].Contains(k)) continue;
                used[s.Id].Add(k);
                var auto = links.Contains(k) || (s.KeyGen != "NONE" && !links.Contains(k) && s.Pk.Count(p => !links.Contains(p)) == 1);
                var restSec = s.Role == "LINE" ? null : RestSection(parts, s.Id);
                plan.Fields.Add(new BField
                {
                    Slot = s.Id, Column = k, Origin = links.Contains(k) ? "link" : "key", Seq = auto ? 900 + used[s.Id].Count : ++seqBySlot[s.Id] + 5,
                    Label = UiCompiler.GuessLabel(k, k, s.Info), Widget = s.Info[k].Kind == "number" ? "number" : "text",
                    Section = auto ? null : restSec, Hidden = auto, ReadOnly = auto ? "Y" : "NEW_ONLY",
                    Required = !auto, Upper = !auto && s.Info[k].Kind == "string",
                });
            }
        }

        // ── Field ids, then resolve @role / #slot references until nothing more drops out ──
        foreach (var f in plan.Fields.Where(f => !f.Dropped))
            f.Id = f.Column is not null ? Camel(f.Column) : f.Role!;
        foreach (var f in plan.Fields.Where(f => !f.Dropped))
        {
            var id = f.Id;
            if (takenIds.Contains(id) || plan.Fields.Any(o => o != f && !o.Dropped && o.Id == id && plan.Fields.IndexOf(o) < plan.Fields.IndexOf(f)))
                id = f.Slot + char.ToUpperInvariant(id[0]) + id[1..];
            f.Id = id;
            takenIds.Add(id);
        }

        var mainMatchers = all.Values.SelectMany(t => Arr(JsonNode.Parse(t.Body)!.AsObject(), "fields"))
            .Where(x => Str(x, "slot") == "main" && Str(x, "match") is { } m && m != "$pk")
            .GroupBy(x => Str(x, "role")!).ToDictionary(g => g.Key, g => Str(g.First(), "match")!);
        string? RoleId(string slot, string role)
        {
            var hit = plan.Fields.FirstOrDefault(f => !f.Dropped && f.Slot == slot && f.Role == role);
            if (hit is not null) return hit.Id;
            // A grid added to an existing screen: find the header's role by its column name.
            if (grid && slot == "main" && mainMatchers.TryGetValue(role, out var m))
                return targetFields.FirstOrDefault(kv => Regex.IsMatch(kv.Key, m)).Value;
            return null;
        }
        string? SlotRef(string slot) => plan.Slots.Any(s => s.Id == slot && s.Table is not null) || (grid && slot == "main") ? slot : null;

        // ── Behaviours: resolved like formulas (a required role missing drops the behaviour) ──
        var headerPk = main?.Pk.FirstOrDefault() ?? targetMain?.Pk.FirstOrDefault();
        async Task<JsonObject?> ResolveBehaviourAsync(JsonObject b, Dictionary<string, string> alias)
        {
            var type = Str(b, "type");
            var slot = "main";
            if (Str(b, "source") is { } srcTok)
            {
                if (Resolve(JsonValue.Create(srcTok), "main", alias, RoleId, SlotRef) is not JsonValue sv) return null;
                slot = sv.GetValue<string>();
            }
            string[] required = type switch
            {
                "lineValues" => ["item", "uom", "qty", "rate", "value"],
                "tax" => ["value", "table", "headCol", "lineCol", "valueCol"],
                "reference" => ["txn", "no", "id", "table", "idCol", "txnCol", "noCol"],
                _ => [],
            };
            var o = new JsonObject { ["type"] = type };
            if (b["source"] is not null) o["source"] = slot;
            foreach (var (k, v) in b)
            {
                if (k is "type" or "source" or "auto") continue;
                if (Resolve(v, slot, alias, RoleId, SlotRef) is { } rv) o[k] = rv;
            }
            // Tax by the house convention: OT_PO_ITEM's tax rows are in OT_PO_TAX, keyed by the header's and the line's ids.
            if (type == "tax" && Bool(b, "auto") && plan.Slots.FirstOrDefault(s => s.Id == slot) is { Table: { } lt } ls && headerPk is not null)
            {
                var taxTable = Regex.Replace(lt, "_ITEM$", "_TAX");
                if (taxTable != lt && await TableMetaAsync(taxTable, ct) is { } tm)
                {
                    string? C(Func<string, bool> p) => tm.Cols.FirstOrDefault(c => p(c.Name))?.Name;
                    o["table"] = taxTable;
                    o["headCol"] = C(c => c.EndsWith("_" + headerPk, StringComparison.Ordinal));
                    o["lineCol"] = C(c => c.EndsWith("_" + ls.Pk[0], StringComparison.Ordinal));
                    o["valueCol"] = C(c => Regex.IsMatch(c, "^[A-Z0-9]+_TAX_VAL$"));
                    o["codeCol"] = C(c => Regex.IsMatch(c, "^[A-Z0-9]+_TAX_CODE$"));
                }
            }
            foreach (var k in o.Where(kv => kv.Value is null).Select(kv => kv.Key).ToList()) o.Remove(k);
            return required.All(o.ContainsKey) ? o : null;
        }
        foreach (var (pb, alias, _) in parts)
            foreach (var b in Arr(pb, "behaviours").OfType<JsonObject>())
                if (await ResolveBehaviourAsync(b, alias) is { } rb) plan.Behaviours.Add(rb);
        // Buttons: a button whose procedure parameters name a field this screen hasn't got is left out.
        foreach (var (pb, alias, _) in parts)
            foreach (var act in Arr(pb, "actions").OfType<JsonObject>())
            {
                var o = new JsonObject();
                var ok = true;
                foreach (var (k, v) in act)
                {
                    if (k is "params" or "enable")
                    {
                        if (Resolve(v, "main", alias, RoleId, SlotRef) is { } rv) o[k] = rv;
                        else if (k == "params") ok = false;   // a parameter with nowhere to come from
                    }
                    else o[k] = v?.DeepClone();
                }
                if (ok) plan.Actions.Add(o);
            }

        var filledByBehaviours = UiBehaviours.Filled(JsonDocument.Parse(plan.Behaviours.ToJsonString()).RootElement.Clone());
        foreach (var f in plan.Fields.Where(f => !f.Dropped && f.Virtual && !filledByBehaviours.Contains($"{f.Slot}.{f.Id}")))
        {
            f.Dropped = true;
            f.Note = "Nothing on this screen fills it — left out.";
        }

        for (var changed = true; changed;)
        {
            changed = false;
            foreach (var f in plan.Fields.Where(f => !f.Dropped && f.Template is not null && f.Column is null && !f.Virtual))
            {
                var alias = parts.First(p => p.Body == FindPart(parts, f.Template!)).Alias;
                if (PickCalc(f.Template!["calc"], f.Slot, alias, RoleId, SlotRef) is null)
                {
                    f.Dropped = true;
                    f.Note = "Needs fields this table doesn't have — left out.";
                    changed = true;
                }
            }
        }

        // ── Final properties ──
        foreach (var f in plan.Fields.Where(f => !f.Dropped))
        {
            var s = plan.Slots.First(x => x.Id == f.Slot);
            var info = f.Column is null ? null : s.Info[f.Column];
            var t = f.Template;
            var alias = t is null ? new Dictionary<string, string>() : parts.First(p => p.Body == FindPart(parts, t)).Alias;
            if (t is not null)
            {
                f.Calc = PickCalc(t["calc"], f.Slot, alias, RoleId, SlotRef)?.ToJsonString();
                f.Default = Resolve(t["default"], f.Slot, alias, RoleId, SlotRef)?.ToJsonString();
                f.Deps = Resolve(t["deps"], f.Slot, alias, RoleId, SlotRef)?.ToJsonString();
                f.Fill = Resolve(t["fill"], f.Slot, alias, RoleId, SlotRef)?.ToJsonString();
                // Rules that name a field this screen doesn't have are left out rather than broken.
                f.VisibleRule = Resolve(t["visible"], f.Slot, alias, RoleId, SlotRef)?.ToJsonString();
                f.ReadOnlyRule = Resolve(t["readonlyRule"], f.Slot, alias, RoleId, SlotRef)?.ToJsonString();
                f.RequiredRule = Resolve(t["requiredRule"], f.Slot, alias, RoleId, SlotRef)?.ToJsonString();
                f.Lookup = Str(t, "lookup") is { } l && lookups.Contains(l) ? l : null;
                if (t["calc"] is not null && f.Calc is null && f.Column is not null) f.ReadOnly = "N";
                if (Str(t, "widget") is null && f.Column is not null) Guess(f, s, lookups);
            }
            else if (f.Origin != "link" && !f.Hidden) Guess(f, s, lookups);
            if (f.Widget is "select" && f.Lookup is null && f.Column is not null) Guess(f, s, lookups);
            if (f.Widget is "select" && f.Lookup is null) f.Widget = "text";

            if (info is not null)
            {
                // The column decides what a template's guess can't: a numeric reference no. is a number, and
                // only text columns are searched (a number search would bypass every index).
                if (info.Kind == "number" && f.Widget is "text" or "textarea") f.Widget = "number";
                if (info.Kind == "date" && f.Widget == "text") f.Widget = "date";
                if (info.Kind != "string") f.Search = false;
            }
            if (f.Column is not null && s.Pk.Contains(f.Column) && f.Origin == "role")
            {
                var generated = s.KeyGen != "NONE" && s.Pk.Count == 1;
                f.ReadOnly = generated ? "Y" : "NEW_ONLY";
                f.Upper = !generated && info!.Kind == "string";
                f.Required = !generated;
            }
            if (f.Widget == "toggle")
            {
                f.FlagValues ??= "Y,N";
                if (f.Default is null && info is { Nullable: false }) f.Default = """{"const":"N"}""";
            }
            // Read-only with nothing to fill it in would never get a value: let the user type it.
            if (f.ReadOnly == "Y" && f.Default is null && f.Calc is null && !f.Hidden && f.Column is not null && !IsAudit(f.Column)
                && !(s.Pk.Contains(f.Column) && s.KeyGen != "NONE"))
                f.ReadOnly = "N";
            f.Required = f.Required || (t is not null && Bool(t, "required")) ||
                         (info is { Nullable: false, HasDefault: false } && f.ReadOnly != "Y" && f.Default is null && f.Calc is null
                          && f.Widget != "toggle" && !f.Hidden && f.Origin is "role" or "extra");
            if (f.Hidden) { f.Required = false; }
        }

        // ── The table's other columns ──
        foreach (var s in plan.Slots.Where(s => s.Table is not null))
        {
            var rest = parts.Select(p => p.Body["rest"]?[ReverseAlias(p.Alias, s.Id)]).FirstOrDefault(r => r is not null);
            var defMode = Str(rest, "mode") ?? "skip";
            var section = s.Role == "LINE" ? null : Str(rest, "section") ?? plan.Fields.FirstOrDefault(f => f.Slot == s.Id && f.Section is not null)?.Section;
            foreach (var c in s.Cols)
            {
                if (used[s.Id].Contains(c.Name) || IsAudit(c.Name) || c.Name == s.CompCol || c.DataType is "BLOB" or "RAW" or "LONG" or "LONG RAW") continue;
                var mustHave = c.NullableYn == "N" && !(c.DefaultLength > 0);
                var key = $"{s.Id}.{c.Name}";
                var choice = req.Extras?.GetValueOrDefault(key);
                var mode = choice?.Mode is "show" or "skip" or "fixed" ? choice.Mode : mustHave && defMode == "skip" ? "show" : defMode;
                var e = new BExtra { Slot = s.Id, Column = c.Name, Label = UiCompiler.GuessLabel(c.Name, c.Name, s.Info), Mode = mode, Value = choice?.Value, MustHave = mustHave, DataType = s.Info[c.Name].Kind };
                plan.Extras.Add(e);
                if (mode == "skip")
                {
                    if (mustHave) plan.Errors.Add($"{s.Table}.{c.Name} must have a value: show it, or give it a fixed value.");
                    continue;
                }
                var f = new BField
                {
                    Slot = s.Id, Column = c.Name, Origin = "extra", Label = e.Label, Section = section, Seq = seqBySlot[s.Id] += 10,
                };
                f.Id = Camel(c.Name);
                if (takenIds.Contains(f.Id)) f.Id = s.Id + char.ToUpperInvariant(f.Id[0]) + f.Id[1..];
                takenIds.Add(f.Id);
                Guess(f, s, lookups);
                e.Widget = f.Widget;
                if (mode == "fixed")
                {
                    if (string.IsNullOrWhiteSpace(e.Value)) { plan.Errors.Add($"Give {c.Name} its fixed value."); continue; }
                    var v = e.Value.Trim();
                    JsonNode? d = e.DataType == "date" && v.Equals("today", StringComparison.OrdinalIgnoreCase) ? new JsonObject { ["today"] = true }
                        : e.DataType == "number" && decimal.TryParse(v, NumberStyles.Number, CultureInfo.InvariantCulture, out var n) ? new JsonObject { ["const"] = n }
                        : e.DataType == "number" ? null : new JsonObject { ["const"] = v };
                    if (d is null) { plan.Errors.Add($"{c.Name}: '{v}' is not a number."); continue; }
                    f.Default = d.ToJsonString();
                    f.Hidden = true;
                    f.ReadOnly = "Y";
                    f.Section = null;
                }
                else
                {
                    if (f.Widget == "toggle") { f.FlagValues = "Y,N"; if (mustHave) f.Default = """{"const":"N"}"""; }
                    f.Required = mustHave && f.Widget != "toggle";
                }
                plan.Fields.Add(f);
            }
        }

        // ── Dependent lists: a City needs its Country, an Area its City and Country ──
        var lookupParams = await LookupParamColumnsAsync(ct);
        foreach (var g in plan.Fields.Where(f => !f.Dropped).GroupBy(f => f.Slot))
            foreach (var f in g.Where(f => f.Lookup is not null && f.Deps is null && f.Column is not null))
                if (lookupParams.TryGetValue(f.Lookup!, out var pc) && pc.Count > 0
                    && SuggestDeps(f.Column!, pc, g.Where(x => x != f && x.Column is not null).Select(x => (x.Id, x.Column!)).ToList()) is { } deps)
                    f.Deps = JsonSerializer.Serialize(deps.Select(d => new { param = d.Param, field = d.Field }));

        // ── Sections: the template's, minus those left empty ──
        foreach (var (pb, alias, gridSlot) in parts)
            foreach (var x in Arr(pb, "sections"))
            {
                var gridRef = Str(x, "grid");
                string? src = null;
                if (gridRef is not null)
                {
                    var gs = alias.GetValueOrDefault(gridRef.TrimStart('#'), gridRef.TrimStart('#'));
                    if (plan.Slots.FirstOrDefault(s => s.Id == gs) is not { Table: not null }) continue;
                    src = gs;
                }
                var id = Str(x, "id")!;
                var finalId = takenSections.Contains(id) ? $"{gridSlot ?? "x"}{char.ToUpperInvariant(id[0])}{id[1..]}" : id;
                takenSections.Add(finalId);
                plan.Sections.Add(new BSection
                {
                    Id = finalId, OwnId = id, Kind = Str(x, "kind") ?? "SECTION", Parent = Str(x, "parent"), Title = Str(x, "title"), TitleAr = Str(x, "titleAr"),
                    Seq = (int?)Num(x, "seq") ?? 0, Cols = (int?)Num(x, "cols") ?? 2, Grid = src, Collapsed = Bool(x, "collapsed"),
                });
            }
        var live = plan.Fields.Where(f => !f.Dropped && !f.Hidden && f.Section is not null).Select(f => f.Section!).ToHashSet(StringComparer.Ordinal);
        plan.Sections.RemoveAll(x => x.Kind == "SECTION" && x.Grid is null && !live.Contains(x.OwnId));
        plan.Sections.RemoveAll(x => x.Kind == "TAB" && !plan.Sections.Any(c => c.Parent == x.OwnId));
        foreach (var f in plan.Fields.Where(f => f.Section is not null && !plan.Sections.Any(x => x.OwnId == f.Section)))
            f.Section = plan.Sections.FirstOrDefault(x => x.Kind == "SECTION" && x.Grid is null)?.OwnId;
        foreach (var f in plan.Fields.Where(f => f.Section is not null))
            f.Section = plan.Sections.First(x => x.OwnId == f.Section).Id;
        foreach (var x in plan.Sections.Where(x => x.Parent is not null))
            x.Parent = plan.Sections.First(p => p.OwnId == x.Parent).Id;

        // ── Screen-level bits ──
        var txnField = plan.Fields.FirstOrDefault(f => !f.Dropped && f.Template is not null && Str(f.Template, "filterMenu") is not null && f.Slot == "main");
        plan.TxnFilterColumn = txnField?.Column;
        plan.Headline = plan.Fields.FirstOrDefault(f => !f.Dropped && f.Headline)?.Id;
        if (main?.Table is { } mt)
        {
            var bare = Regex.Replace(mt, "^(ERP_)?(OM|FM|OT|FT|OS|OR|ADM|HRM|HRT|MT|PM)_", "");
            var core = Regex.Replace(bare, "_(HEAD|HDR|H)$", "");
            plan.SuggestedTitle = core.Length <= 3 ? core : UiCompiler.GuessLabel(core, mt, null);   // PO, SO, GRN stay capitals
            plan.SuggestedId = Regex.Replace(bare.ToLowerInvariant(), "_(head|hdr|h)$", "");
            if (plan.SuggestedId.Length > 40) plan.SuggestedId = plan.SuggestedId[..40];
        }
        foreach (var f in plan.Fields.Where(f => f.Dropped && f.Matchable && f.Note is not null && f.Template is not null && Bool(f.Template, "required")
                     && !(Str(f.Template, "group") is { } g && plan.Fields.Any(o => !o.Dropped && o.Template is not null && Str(o.Template, "group") == g))))
            plan.Warnings.Add($"{f.Label}: no column found in {plan.Slots.First(s => s.Id == f.Slot).Table}.");
        return plan;
    }

    /// <summary>The UI_FIELD columns of a planned field, as the designer stores them (keys excluded).</summary>
    private static Dictionary<string, object?> FieldColumns(BField f) => new(StringComparer.Ordinal)
    {
        ["FLD_COLUMN"] = f.Column, ["FLD_LABEL_EN"] = Cut(f.Label, 100), ["FLD_LABEL_AR"] = f.LabelAr, ["FLD_WIDGET"] = f.Widget,
        ["FLD_SEC"] = f.Section, ["FLD_SEQ"] = f.Seq, ["FLD_REQUIRED"] = f.Required ? "Y" : "N", ["FLD_READONLY"] = f.ReadOnly,
        ["FLD_HIDDEN"] = f.Hidden ? "Y" : "N", ["FLD_UPPER"] = f.Upper ? "Y" : "N", ["FLD_MIN"] = f.Min, ["FLD_MAX"] = f.Max,
        ["FLD_DEFAULT"] = f.Default, ["FLD_LOOKUP"] = f.Lookup, ["FLD_LOOKUP_DEPS"] = f.Deps, ["FLD_LOOKUP_FILL"] = f.Fill, ["FLD_CALC"] = f.Calc,
        ["FLD_FLAG_VALUES"] = f.FlagValues, ["FLD_IN_LIST"] = f.ListSeq is null ? "N" : "Y", ["FLD_LIST_SEQ"] = f.ListSeq,
        ["FLD_LIST_LABEL_EN"] = f.ListLabel, ["FLD_LIST_KIND"] = f.ListKind, ["FLD_LIST_WIDTH"] = f.Width, ["FLD_SECONDARY"] = f.Secondary ? "Y" : "N",
        ["FLD_SEARCHABLE"] = f.Search ? "Y" : "N", ["FLD_TOTAL"] = f.Total ? "SUM" : null, ["FLD_VISIBLE_RULE"] = f.VisibleRule,
        ["FLD_READONLY_RULE"] = f.ReadOnlyRule, ["FLD_REQUIRED_RULE"] = f.RequiredRule, ["FLD_OPTIONS"] = f.Options,
        ["FLD_PLACEHOLDER_EN"] = f.Placeholder, ["FLD_HELP_EN"] = f.Help,
    };

    private static void InsertField(SqlBatch batch, string scr, BField f, string uid)
    {
        var cols = FieldColumns(f);
        var names = cols.Keys.ToList();
        var binds = new Dictionary<string, object?>(StringComparer.Ordinal) { ["scr"] = scr, ["src"] = f.Slot, ["id"] = f.Id, ["p_uid"] = uid };
        for (var i = 0; i < names.Count; i++) binds[$"c{i}"] = cols[names[i]];
        batch.Add($"""
            INSERT INTO UI_FIELD (FLD_SCR_ID, FLD_SRC, FLD_ID, FLD_CR_UID, {string.Join(", ", names)})
            VALUES (:scr, :src, :id, :p_uid, {string.Join(", ", names.Select((_, i) => $":c{i}"))})
            """, binds);
    }

    /// <summary>
    /// Statements run as one anonymous PL/SQL block; each statement's binds get their own prefix
    /// (:scr → :b3_scr), so the same names can repeat across statements.
    /// </summary>
    private sealed class SqlBatch
    {
        private readonly System.Text.StringBuilder _sql = new("BEGIN\n");
        private readonly DynamicParameters _p = new();
        private int _n;

        public void Add(string sql, object args) =>
            Add(sql, args.GetType().GetProperties().ToDictionary(p => p.Name, p => p.GetValue(args)));

        public void Add(string sql, IReadOnlyDictionary<string, object?> args)
        {
            var i = _n++;
            _sql.Append(Regex.Replace(sql.Trim(), @":(\w+)", m => $":b{i}_{m.Groups[1].Value}")).Append(";\n");
            foreach (var (name, value) in args) _p.Add($"b{i}_{name}", value);
        }

        public bool Empty => _n == 0;

        public (string Sql, DynamicParameters Params) Build() => (_sql + "END;", _p);
    }

    private sealed record TplCache(string Signature, Dictionary<string, TplRow> Rows);
    private static TplCache? _templates;   // a reference: swapped whole, never seen half-written

    /// <summary>
    /// The active templates. Bodies are CLOBs (a round trip each), so they are kept until a template's
    /// id, version or freeze flag changes — one cheap query tells.
    /// </summary>
    private async Task<Dictionary<string, TplRow>> TemplatesAsync(CancellationToken ct)
    {
        var sig = await _sql.ExecuteScalarAsync<string>("""
            SELECT LISTAGG(TPL_ID || ':' || TPL_VERSION || ':' || TPL_FRZ_FLAG || ':' || TO_CHAR(TPL_UPD_DT, 'YYYYMMDDHH24MISS'), ',')
                   WITHIN GROUP (ORDER BY TPL_ID) FROM UI_TEMPLATE
            """, ct: ct) ?? "";
        if (_templates is { } c && c.Signature == sig) return c.Rows;
        var rows = (await _sql.QueryAsync<TplRow>("""
            SELECT TPL_ID AS Id, TPL_LAYOUT AS Layout, TPL_NAME_EN AS NameEn, TPL_NAME_AR AS NameAr, TPL_DESC_EN AS DescEn,
                   TPL_ICON AS Icon, TPL_SEQ AS Seq, TPL_VERSION AS Version, TPL_SYSTEM AS SystemYn, TPL_FRZ_FLAG AS FrozenYn, TPL_BODY AS Body
              FROM UI_TEMPLATE
            """, ct: ct)).ToDictionary(t => t.Id, StringComparer.Ordinal);
        _templates = new TplCache(sig, rows);
        return rows;
    }

    private sealed record TableMeta(List<GenColumn> Cols, List<string> Pk, bool HasSeq, List<GenFk> Fks, HashSet<string> YnCols, DateTime LoadedAt);

    /// <summary>
    /// A table's columns, keys, foreign keys, Y/N checks and SEQ_&lt;table&gt; — kept for a few minutes, because
    /// the data dictionary is slow (~1.5 s a table) and the wizard asks again after every change.
    /// </summary>
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, TableMeta> _tableMeta = new(StringComparer.Ordinal);

    private async Task<TableMeta?> TableMetaAsync(string table, CancellationToken ct)
    {
        if (_tableMeta.TryGetValue(table, out var hit) && DateTime.UtcNow - hit.LoadedAt < TimeSpan.FromMinutes(5)) return hit;
        var cols = (await _sql.QueryAsync<GenColumn>("""
            SELECT COLUMN_NAME AS Name, DATA_TYPE AS DataType, CHAR_LENGTH AS CharLength, NULLABLE AS NullableYn, DEFAULT_LENGTH AS DefaultLength
              FROM USER_TAB_COLUMNS WHERE TABLE_NAME = :tbl ORDER BY COLUMN_ID
            """, new { tbl = table }, ct)).ToList();
        if (cols.Count == 0) return null;
        var pk = (await _sql.QueryAsync<string>("""
            SELECT cc.COLUMN_NAME FROM USER_CONSTRAINTS c JOIN USER_CONS_COLUMNS cc ON cc.CONSTRAINT_NAME = c.CONSTRAINT_NAME
             WHERE c.TABLE_NAME = :tbl AND c.CONSTRAINT_TYPE = 'P' ORDER BY cc.POSITION
            """, new { tbl = table }, ct)).ToList();
        if (pk.Count == 0) pk = [cols[0].Name];   // no PK (e.g. a view): the first column addresses rows
        var seqName = $"SEQ_{table}";
        var hasSeq = seqName.Length <= 128 && await _sql.ExecuteScalarAsync<decimal>(
            "SELECT COUNT(*) FROM USER_SEQUENCES WHERE SEQUENCE_NAME = :seqName", new { seqName }, ct) > 0;
        var fks = (await _sql.QueryAsync<GenFk>("""
            SELECT cc.COLUMN_NAME AS ColumnName, rc.TABLE_NAME AS RefTable, rcc.COLUMN_NAME AS RefColumn, c.CONSTRAINT_NAME AS ConstraintName
              FROM USER_CONSTRAINTS c
              JOIN USER_CONS_COLUMNS cc ON cc.CONSTRAINT_NAME = c.CONSTRAINT_NAME
              JOIN USER_CONSTRAINTS rc ON rc.CONSTRAINT_NAME = c.R_CONSTRAINT_NAME
              JOIN USER_CONS_COLUMNS rcc ON rcc.CONSTRAINT_NAME = rc.CONSTRAINT_NAME AND rcc.POSITION = cc.POSITION
             WHERE c.TABLE_NAME = :tbl AND c.CONSTRAINT_TYPE = 'R'
             ORDER BY c.CONSTRAINT_NAME, cc.POSITION
            """, new { tbl = table }, ct)).ToList();
        var checks = await _sql.QueryAsync<GenCheck>("""
            SELECT cc.COLUMN_NAME AS ColumnName, c.SEARCH_CONDITION_VC AS Condition
              FROM USER_CONSTRAINTS c JOIN USER_CONS_COLUMNS cc ON cc.CONSTRAINT_NAME = c.CONSTRAINT_NAME
             WHERE c.TABLE_NAME = :tbl AND c.CONSTRAINT_TYPE = 'C'
            """, new { tbl = table }, ct);
        var yn = checks.Where(c => c.Condition is not null && Regex.IsMatch(c.Condition, @"IN\s*\(\s*'Y'\s*,\s*'N'\s*\)|IN\s*\(\s*'N'\s*,\s*'Y'\s*\)", RegexOptions.IgnoreCase))
            .Select(c => c.ColumnName).ToHashSet(StringComparer.Ordinal);
        var meta = new TableMeta(cols, pk, hasSeq, fks, yn, DateTime.UtcNow);
        _tableMeta[table] = meta;
        return meta;
    }

    /// <summary>Widget and lookup from the column alone: Y/N flags, dates, numbers, long text, foreign keys / known code columns.</summary>
    private void Guess(BField f, BSlot s, HashSet<string> lookups)
    {
        if (f.Column is null) return;
        var c = s.Cols.First(x => x.Name == f.Column);
        var kind = s.Info[c.Name].Kind;
        var flag = s.YnCols.Contains(c.Name) || (kind == "string" && c.CharLength == 1 && Regex.IsMatch(c.Name, "_(FLAG|YN)$"));
        f.Widget = flag ? "toggle" : kind == "date" ? "date" : kind == "number" ? "number"
            : kind == "lob" || (kind == "string" && c.CharLength > 200) ? "textarea" : "text";
        if (f.Widget is not ("text" or "number")) return;
        if (s.Role == "LINE" && c.Name.EndsWith("_ITEM_CODE", StringComparison.Ordinal)) { f.Widget = "item"; return; }
        var fk = s.Fks.FirstOrDefault(x => x.ColumnName == c.Name && lookups.Contains($"fk_{x.RefTable}_{x.RefColumn}".ToLowerInvariant()));
        var lookup = fk is not null ? $"fk_{fk.RefTable}_{fk.RefColumn}".ToLowerInvariant()
            : SuffixLookups.FirstOrDefault(x => c.Name.EndsWith(x.Suffix, StringComparison.Ordinal) && lookups.Contains(x.Lookup)).Lookup;
        if (lookup is null) return;
        f.Widget = "select";
        f.Lookup = lookup;
    }

    private static List<string> LinkCols(BSlot s) =>
        s.Link is null ? [] : s.Link.Split(',').Select(p => p.Split('=')[0]).ToList();

    private static string? RestSection(List<(JsonObject Body, Dictionary<string, string> Alias, string? GridSlot)> parts, string slot) =>
        parts.Select(p => Str(p.Body["rest"]?[ReverseAlias(p.Alias, slot)], "section")).FirstOrDefault(x => x is not null);

    private static string ReverseAlias(Dictionary<string, string> alias, string slot) =>
        alias.FirstOrDefault(kv => kv.Value == slot).Key ?? slot;

    private static JsonObject FindPart(List<(JsonObject Body, Dictionary<string, string> Alias, string? GridSlot)> parts, JsonNode field) =>
        parts.First(p => Arr(p.Body, "fields").Contains(field)).Body;

    /// <summary>"calc" may be one expression or a list of alternatives: the first whose references all resolve.</summary>
    private static JsonNode? PickCalc(JsonNode? calc, string slot, Dictionary<string, string> alias,
        Func<string, string, string?> roleId, Func<string, string?> slotRef)
    {
        if (calc is null) return null;
        var options = calc is JsonArray a ? a.ToList() : [calc];
        return options.Select(o => Resolve(o, slot, alias, roleId, slotRef)).FirstOrDefault(r => r is not null);
    }

    /// <summary>
    /// A copy of a template expression with "@role" / "@slot.role" swapped for field ids and "#slot" for the
    /// source id — or null when any of them doesn't exist in this screen.
    /// </summary>
    private static JsonNode? Resolve(JsonNode? node, string slot, Dictionary<string, string> alias,
        Func<string, string, string?> roleId, Func<string, string?> slotRef)
    {
        if (node is null) return null;
        var ok = true;
        string Swap(string text)
        {
            if (text.StartsWith('#'))
            {
                var target = alias.GetValueOrDefault(text[1..], text[1..]);
                var r = slotRef(target);
                if (r is null) ok = false;
                return r ?? text;
            }
            return RoleRefRx().Replace(text, m =>
            {
                var s = m.Groups[1].Success ? alias.GetValueOrDefault(m.Groups[1].Value, m.Groups[1].Value) : slot;
                var id = roleId(s, m.Groups[2].Value);
                if (id is null) ok = false;
                return id ?? m.Value;
            });
        }
        JsonNode? Walk(JsonNode? n) => n switch
        {
            null => null,
            JsonObject o => new JsonObject(o.Select(kv => KeyValuePair.Create(Swap(kv.Key), Walk(kv.Value)))),
            JsonArray a => new JsonArray(a.Select(Walk).ToArray()),
            JsonValue v when v.TryGetValue<string>(out var s) => JsonValue.Create(Swap(s)),
            _ => n.DeepClone(),
        };
        var result = Walk(node);
        return ok ? result : null;
    }

    private static string Camel(string col)
    {
        var parts = Regex.Replace(col.ToLowerInvariant(), "[^a-z0-9_]", "").Split('_', StringSplitOptions.RemoveEmptyEntries);
        var id = parts[0] + string.Concat(parts.Skip(1).Select(w => char.ToUpperInvariant(w[0]) + w[1..]));
        return char.IsLetter(id[0]) ? id : "f" + id;
    }

    private static IEnumerable<JsonNode> Arr(JsonNode? o, string key) => (o?[key] as JsonArray)?.Where(x => x is not null).Select(x => x!) ?? [];
    private static IEnumerable<KeyValuePair<string, JsonNode?>> Obj(JsonNode? o, string key) =>
        (IEnumerable<KeyValuePair<string, JsonNode?>>?)(o?[key] as JsonObject) ?? [];
    private static string? Str(JsonNode? o, string key) => o?[key] is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;
    private static bool Bool(JsonNode? o, string key) => o?[key] is JsonValue v && v.TryGetValue<bool>(out var b) && b;
    private static decimal? Num(JsonNode? o, string key) => o?[key] is JsonValue v && v.TryGetValue<decimal>(out var d) ? d : null;

    private sealed class TplRow
    {
        public string Id { get; set; } = "";
        public string Layout { get; set; } = "";
        public string NameEn { get; set; } = "";
        public string? NameAr { get; set; }
        public string? DescEn { get; set; }
        public string? Icon { get; set; }
        public int Seq { get; set; }
        public int Version { get; set; }
        public string SystemYn { get; set; } = "N";
        public string FrozenYn { get; set; } = "N";
        public string Body { get; set; } = "{}";
    }

    private sealed class BPlan
    {
        public string? Fatal;
        public string TemplateId = "", TemplateName = "", Layout = "", Kind = "MASTER";
        public int TemplateVersion;
        public string? Icon, Hook, Headline, TxnFilterColumn, TargetScreen, SuggestedId, SuggestedTitle;
        public List<BSlot> Slots { get; } = [];
        public List<BField> Fields { get; } = [];
        public List<BExtra> Extras { get; } = [];
        public List<BSection> Sections { get; } = [];
        public List<string> Errors { get; } = [];
        public List<string> Warnings { get; } = [];
        public JsonArray Behaviours { get; } = [];
        public JsonArray Actions { get; } = [];
    }

    private sealed class BSlot
    {
        public string Id { get; set; } = "";
        public string Label { get; set; } = "";
        public string? Hint { get; set; }
        public string Role { get; set; } = "MAIN";
        public string? Table { get; set; }
        public List<GenColumn> Cols { get; set; } = [];
        public Dictionary<string, UiColumnInfo> Info { get; set; } = new();
        public List<string> Pk { get; set; } = [];
        public string KeyGen { get; set; } = "NONE";
        public string? CompCol { get; set; }
        public string? Link { get; set; }
        public List<string>? ParentPk { get; set; }
        public List<GenFk> Fks { get; set; } = [];
        public HashSet<string> YnCols { get; set; } = [];
    }

    private sealed class BField
    {
        public string Slot { get; set; } = "";
        public string? Role { get; set; }
        public string Id { get; set; } = "";
        public string? Column { get; set; }
        public string Label { get; set; } = "";
        public string? LabelAr { get; set; }
        public string Widget { get; set; } = "text";
        public string? Section { get; set; }
        public int Seq { get; set; }
        public bool Required { get; set; }
        public string ReadOnly { get; set; } = "N";
        public bool Hidden { get; set; }
        public bool Upper { get; set; }
        public decimal? Min { get; set; }
        public decimal? Max { get; set; }
        public int? Width { get; set; }
        public bool Total { get; set; }
        public int? ListSeq { get; set; }
        public string? ListLabel { get; set; }
        public string? ListKind { get; set; }
        public bool Secondary { get; set; }
        public bool Search { get; set; }
        public bool Headline { get; set; }
        public string? Lookup { get; set; }
        public string? Default { get; set; }
        public string? Calc { get; set; }
        public string? Deps { get; set; }
        public string? Fill { get; set; }
        public string? FlagValues { get; set; }
        public string? VisibleRule { get; set; }
        public string? ReadOnlyRule { get; set; }
        public string? RequiredRule { get; set; }
        public string? Options { get; set; }
        public string? Placeholder { get; set; }
        public string? Help { get; set; }
        public string Origin { get; set; } = "role";   // role | key | link | extra
        public bool Matchable { get; set; }
        public bool Dropped { get; set; }
        /// <summary>No column, no formula: a behaviour fills it (a line's tax, the reference's date). Kept only if one does.</summary>
        public bool Virtual { get; set; }
        public string? Note { get; set; }
        public JsonNode? Template { get; set; }
    }

    private sealed class BExtra
    {
        public string Slot { get; set; } = "";
        public string Column { get; set; } = "";
        public string Label { get; set; } = "";
        public string Widget { get; set; } = "text";
        public string Mode { get; set; } = "skip";
        public string? Value { get; set; }
        public bool MustHave { get; set; }
        public string DataType { get; set; } = "string";
    }

    private sealed class BSection
    {
        public string Id { get; set; } = "";
        public string OwnId { get; set; } = "";
        public string Kind { get; set; } = "SECTION";
        public string? Parent { get; set; }
        public string? Title { get; set; }
        public string? TitleAr { get; set; }
        public int Seq { get; set; }
        public int Cols { get; set; }
        public string? Grid { get; set; }
        public bool Collapsed { get; set; }
    }
}
