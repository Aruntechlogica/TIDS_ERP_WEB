using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;

namespace ERP.API.Metadata;

/// <summary>
/// A screen with the request's overrides applied: the server-side definition (for the data
/// engine and validation) plus the browser payload, already serialised, and its ETag.
/// </summary>
public sealed record ResolvedScreen(UiScreenDef Def, byte[] ClientJson, string ETag);

/// <summary>
/// Applies UI_OVERRIDE for the request (menu / txn → company → group, most specific wins) and
/// projects the result for the browser. Cached per (screen version, and only the scopes the
/// screen actually overrides), so a screen without company/group overrides is built once and
/// shared by every user; each request then costs a dictionary lookup — no JSON work at all.
/// </summary>
public sealed class UiResolver
{
    private readonly IMemoryCache _cache;

    public UiResolver(IMemoryCache cache) => _cache = cache;

    private sealed record CacheKey(string Screen, int Version, string Hash, string? Menu, string? Txn, string? Company, string? Group);

    public ResolvedScreen Resolve(PublishedScreen screen, UiMenuLink? menu, string? compCode, string? groupId)
    {
        var used = screen.ScopesUsed;
        var key = new CacheKey(screen.Id, screen.Version, screen.Hash, menu?.MenuId,
            used.Contains("TXN") ? menu?.TxnCode : null,
            used.Contains("COMPANY") ? compCode : null,
            used.Contains("GROUP") ? groupId : null);
        return _cache.GetOrCreate(key, e =>
        {
            e.SlidingExpiration = TimeSpan.FromMinutes(30);
            return Build(screen.Def, screen.Version, menu, key.Txn, key.Company, key.Group);
        })!;
    }

    /// <summary>Uncached — for previewing a draft that was compiled but not published.</summary>
    public static ResolvedScreen Build(UiScreenDef def, int version, UiMenuLink? menu, string? txn, string? compCode, string? groupId)
    {
        var applied = ApplyOverrides(def, menu?.MenuId, txn ?? menu?.TxnCode, compCode, groupId);
        var bytes = JsonSerializer.SerializeToUtf8Bytes(ToClient(applied, version, menu), UiJson.Client);
        return new ResolvedScreen(applied, bytes, $"\"{UiJson.Hash(bytes)[..32]}\"");
    }

    // ── Overrides ───────────────────────────────────────────────────────────────

    private static UiScreenDef ApplyOverrides(UiScreenDef def, string? menuId, string? txn, string? comp, string? group)
    {
        var matching = def.Overrides
            .Where(o => o.Scope switch
            {
                "MENU" => o.ScopeValue == menuId,
                "TXN" => o.ScopeValue == txn,
                "COMPANY" => o.ScopeValue == comp,
                "GROUP" => o.ScopeValue == group,
                _ => false,
            })
            .OrderBy(o => UiRegistry.ScopeRank(o.Scope))   // stable: same-scope rows keep OVR_SYS_ID order
            .ToList();
        if (matching.Count == 0) return def;

        var title = def.Title;
        var subtitle = def.Subtitle;
        var sections = def.Sections.ToList();
        var fields = def.Fields.ToList();
        var actions = def.Actions.ToList();

        foreach (var o in matching)
        {
            var p = o.Props;
            switch (o.TargetType)
            {
                case "SCREEN":
                    title = Text(p, "title", title) ?? title;
                    subtitle = Text(p, "subtitle", subtitle);
                    break;
                case "SECTION":
                    var si = sections.FindIndex(s => s.Id == o.TargetId);
                    if (si < 0) break;
                    var sec = sections[si];
                    sections[si] = sec with
                    {
                        Title = Text(p, "title", sec.Title), Hidden = Bool(p, "hidden") ?? sec.Hidden, Seq = Int(p, "seq") ?? sec.Seq,
                        Cols = Int(p, "cols") ?? sec.Cols, Collapsed = Bool(p, "collapsed") ?? sec.Collapsed,
                    };
                    break;
                case "FIELD":
                    var dot = o.TargetId!.IndexOf('.');
                    var (src, fid) = dot < 0 ? ("main", o.TargetId) : (o.TargetId[..dot], o.TargetId[(dot + 1)..]);
                    var fi = fields.FindIndex(f => f.Source == src && f.Id == fid);
                    if (fi < 0) break;
                    var f = fields[fi];
                    fields[fi] = f with
                    {
                        Label = Text(p, "label", f.Label) ?? f.Label, Placeholder = Text(p, "placeholder", f.Placeholder),
                        Help = Text(p, "help", f.Help), Hidden = Bool(p, "hidden") ?? f.Hidden,
                        ReadOnly = ReadOnly(p) ?? f.ReadOnly, Required = Bool(p, "required") ?? f.Required,
                        Default = p.TryGetProperty("default", out var d) ? d : f.Default, Seq = Int(p, "seq") ?? f.Seq,
                        Section = Str(p, "section") ?? f.Section, Span = Int(p, "span") ?? f.Span,
                        MaxLength = Int(p, "maxLength") is { } ml && (f.MaxLength is null || ml <= f.MaxLength) ? ml : f.MaxLength,
                        InList = Bool(p, "inList") ?? f.InList,
                        ListSeq = (Bool(p, "inList") ?? f.InList) ? f.ListSeq ?? f.Seq : null,
                    };
                    break;
                case "ACTION":
                    var ai = actions.FindIndex(a => a.Id == o.TargetId);
                    if (ai < 0) break;
                    var a = actions[ai];
                    actions[ai] = a with { Label = Text(p, "label", a.Label), Hidden = Bool(p, "hidden") ?? a.Hidden, Confirm = Text(p, "confirm", a.Confirm) };
                    break;
            }
        }

        return def with
        {
            Title = title, Subtitle = subtitle,
            Sections = sections.OrderBy(s => s.Seq).ThenBy(s => s.Id, StringComparer.Ordinal).ToList(),
            Fields = fields.OrderBy(f => f.Source, StringComparer.Ordinal).ThenBy(f => f.Seq).ThenBy(f => f.Id, StringComparer.Ordinal).ToList(),
            Actions = actions,
        };
    }

    // Override text merges per language: {"label":{"en":"Client"}} keeps the Arabic label.
    private static LocalText? Text(JsonElement p, string name, LocalText? current)
    {
        if (!p.TryGetProperty(name, out var t) || t.ValueKind != JsonValueKind.Object) return current;
        var en = t.TryGetProperty("en", out var e) ? e.GetString() : current?.En;
        var ar = t.TryGetProperty("ar", out var r) ? r.GetString() : current?.Ar;
        return LocalText.Of(en, ar);
    }

    private static bool? Bool(JsonElement p, string name) =>
        p.TryGetProperty(name, out var v) && v.ValueKind is JsonValueKind.True or JsonValueKind.False ? v.GetBoolean() : null;

    private static int? Int(JsonElement p, string name) =>
        p.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var i) ? i : null;

    private static string? Str(JsonElement p, string name) =>
        p.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    private static string? ReadOnly(JsonElement p) =>
        !p.TryGetProperty("readonly", out var v) ? null
        : v.ValueKind == JsonValueKind.True ? "Y"
        : v.ValueKind == JsonValueKind.False ? "N"
        : v.ValueKind == JsonValueKind.String && v.GetString() == "NEW_ONLY" ? "NEW_ONLY" : null;

    // ── Browser projection — an allowlist: nothing is sent unless it is named here ─────

    private static ClientScreen ToClient(UiScreenDef def, int version, UiMenuLink? menu)
    {
        var main = def.Sources.First(s => s.Role == "MAIN");
        string? FieldFor(UiSourceDef src, string column) =>
            def.Fields.FirstOrDefault(f => f.Source == src.Id && f.Column == column)?.Id;

        return new ClientScreen(
            def.Id, version, def.Kind, def.Title, def.Subtitle, def.Icon, def.Component, def.DisplayField, def.PageSize,
            main.KeyColumns.Select(k => FieldFor(main, k)!).ToList(),
            def.Sources.Select(s => new ClientSource(s.Id, s.Role, s.ParentSource,
                s.KeyColumns.Select(k => FieldFor(s, k)!).ToList(), s.ReadOnly, s.LockRule, s.LockMessage, s.MinRows)).ToList(),
            def.Sections.Select(s => new ClientSection(s.Id, s.Kind, s.Parent, s.Title, s.Seq, s.Cols, s.Source, s.Component,
                s.Icon, s.OnCreate, s.Collapsed, s.VisibleRule, s.Hidden)).ToList(),
            def.Fields.Select(f => ToClient(def, f)).ToList(),
            def.Actions.Select(a => new ClientAction(a.Id, a.Label, a.Icon, a.Place, a.Type,
                a.Type is "BUILTIN" or "NAVIGATE" or "REPORT" ? a.Target : null,   // PROC / HOOK targets stay on the server
                a.Confirm, a.EnableRule, a.Perm, a.Seq, a.Hidden,
                a.Params is { ValueKind: JsonValueKind.Object } ap && ap.TryGetProperty(UiCompiler.LabelRuleKey, out var lr) ? lr : null,
                a.Place == "FIELD" && a.Params is { ValueKind: JsonValueKind.Object } fp ? FieldAction(fp) : null)).ToList(),
            menu is null ? null : new ClientMenu(menu.MenuId, menu.Params));
    }

    private static ClientFieldAction? FieldAction(JsonElement p) =>
        p.TryGetProperty("field", out var f) && f.ValueKind == JsonValueKind.String
            ? new ClientFieldAction(f.GetString()!,
                p.TryGetProperty("inputs", out var i) && i.ValueKind == JsonValueKind.Array
                    ? i.EnumerateArray().Where(e => e.ValueKind == JsonValueKind.String).Select(e => e.GetString()!).ToList() : [],
                p.TryGetProperty("pick", out var k) && k.ValueKind == JsonValueKind.String ? k.GetString() : null)
            : null;

    private static ClientField ToClient(UiScreenDef def, UiFieldDef f)
    {
        var src = def.Sources.First(s => s.Id == f.Source);
        var dataType = f.Widget == "toggle" ? "flag"
            : f.Column is not null && src.Columns.TryGetValue(f.Column, out var col) ? col.Kind : "string";
        var lookup = f.Lookup is null ? null : def.Lookups.FirstOrDefault(l => l.Id == f.Lookup);
        var hasRules = f.VisibleRule is not null || f.ReadOnlyRule is not null || f.RequiredRule is not null;
        return new ClientField(
            f.Id, f.Source, f.Label, f.Widget, dataType, f.Section, f.Seq, f.Span, f.Required,
            f.ReadOnly switch { "Y" => true, "NEW_ONLY" => "newOnly", _ => null },
            f.Hidden, f.Upper, f.MaxLength, f.Min, f.Max, f.Pattern, f.Format, f.Placeholder, f.Help, f.Default, f.MirrorFrom,
            lookup is null ? null : new ClientLookup(lookup.Id, lookup.Cache, lookup.MinChars, f.LookupDeps,
                f.LookupFill?.ToDictionary(kv => kv.Key, kv => lookup.ExtraColumns.ToList().IndexOf(kv.Value), StringComparer.Ordinal),
                lookup.MaxRows, lookup.Display == "CODE_NAME" ? null : lookup.Display),
            f.Options,
            hasRules ? new ClientRules(f.VisibleRule, f.ReadOnlyRule, f.RequiredRule) : null,
            f.Calc,
            f.FlagValues is { Count: 2 } fv ? new ClientFlag(fv[0], fv[1]) : null,
            f.InList ? new ClientList(f.ListSeq ?? f.Seq, f.ListWidth, f.ListKind, f.Secondary, f.ListLabel) : null,
            f.Searchable, f.Total,
            lookup is null ? f.LookupDeps : null,   // dependencies of a picker without a lookup (item / UOM / item name)
            f.Pull is { } p && def.Lookups.FirstOrDefault(l => l.Id == p.Lookup) is { } pl
                ? new ClientPull(p.Into, p.Param, p.Map.ToDictionary(kv => kv.Key, kv => pl.ExtraColumns.ToList().IndexOf(kv.Value), StringComparer.Ordinal),
                    p.Window, p.Qty, p.Match, p.Button, p.Title)
                : null,
            // Only when to ask and what it depends on: the routine / view and its arguments stay on the server.
            f.Server is { } sv ? new ClientServer(sv.When, sv.Deps) : null,
            // The headings only: the table, its columns and conditions stay on the server.
            f.Detail is { } dt
                ? new ClientDetail(dt.Title, dt.Empty,
                    dt.From is null ? null : dt.Cols.Select(c => new ClientDetailCol(c.Label, c.Kind, c.Total)).ToList(),
                    dt.DeriveBase is { } db && dt.DerivePart is { } dp ? new ClientDerive(db, dp) : null)
                : null);
    }
}

// What the browser receives. Serialised with UiJson.Client (false / 0 / null omitted).
internal sealed record ClientScreen(string Id, int Version, string Kind, LocalText Title, LocalText? Subtitle, string? Icon,
    string? Component, string DisplayField, int PageSize, IReadOnlyList<string> Keys, IReadOnlyList<ClientSource> Sources,
    IReadOnlyList<ClientSection> Sections, IReadOnlyList<ClientField> Fields, IReadOnlyList<ClientAction> Actions, ClientMenu? Menu);

internal sealed record ClientSource(string Id, string Role, string? Parent, IReadOnlyList<string> Keys, bool ReadOnly,
    JsonElement? LockRule, LocalText? LockMessage, int? MinRows);

internal sealed record ClientSection(string Id, string Kind, string? Parent, LocalText? Title, int Seq, int Cols, string? Source,
    string? Component, string? Icon, bool OnCreate, bool Collapsed, JsonElement? VisibleRule, bool Hidden);

internal sealed record ClientField(string Id, string Source, LocalText Label, string Widget, string DataType, string? Section, int Seq,
    int Span, bool Required, object? ReadOnly, bool Hidden, bool Upper, int? MaxLength, decimal? Min, decimal? Max, string? Pattern,
    string? Format, LocalText? Placeholder, LocalText? Help, JsonElement? Default, string? MirrorFrom, ClientLookup? Lookup,
    JsonElement? Options, ClientRules? Rules, JsonElement? Calc, ClientFlag? Flag, ClientList? List, bool Searchable, string? Total,
    JsonElement? Deps, ClientPull? Pull, ClientServer? Server = null, ClientDetail? Detail = null);

internal sealed record ClientServer(string When, IReadOnlyList<string> Deps);

/// <summary>A line cell's breakdown: its headings (rows from GET …/detail/{source}/{field}?id=&amp;row=), or what to derive it from.</summary>
internal sealed record ClientDetail(LocalText? Title, LocalText? Empty, IReadOnlyList<ClientDetailCol>? Cols, ClientDerive? Derive);
internal sealed record ClientDetailCol(LocalText Label, string Kind, bool Total);
internal sealed record ClientDerive(string Base, string Part);

/// <summary>Rows come from GET /api/ui/lookup/{screen}/{field}?pull=true&amp;{param}=value; map: line field → extras index.
/// Window: the lines are ticked in a pull window (Button opens it), Qty capped at what the reference has, Match merges repeats.</summary>
internal sealed record ClientPull(string Into, string Param, IReadOnlyDictionary<string, int> Map,
    bool Window = false, string? Qty = null, string? Match = null, LocalText? Button = null, LocalText? Title = null);

/// <summary>MaxRows: a searched (NONE) list that comes back this full may have more rows — the browser then asks the server as the
/// user types. Display: how an option reads, when not "CODE - NAME".</summary>
internal sealed record ClientLookup(string Id, string Cache, int MinChars, JsonElement? Deps, IReadOnlyDictionary<string, int>? Fill,
    int MaxRows, string? Display);

internal sealed record ClientRules(JsonElement? Visible, JsonElement? ReadOnly, JsonElement? Required);

internal sealed record ClientFlag(string On, string Off);

internal sealed record ClientList(int Seq, int? Width, string? Kind, bool Secondary, LocalText? Label);

internal sealed record ClientAction(string Id, LocalText? Label, string? Icon, string Place, string Type, string? Target,
    LocalText? Confirm, JsonElement? EnableRule, string Perm, int Seq, bool Hidden, JsonElement? LabelRule = null, ClientFieldAction? Field = null);

/// <summary>A field action's place and small form: the dropdown it sits under, the fields it asks for, the one the dropdown takes.
/// Its handler and arguments stay on the server.</summary>
internal sealed record ClientFieldAction(string Field, IReadOnlyList<string> Inputs, string? Pick);

internal sealed record ClientMenu(string Id, JsonElement? Params);
