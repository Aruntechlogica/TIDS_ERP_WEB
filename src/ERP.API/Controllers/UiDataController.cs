using System.Security.Claims;
using System.Text.Json;
using ERP.API.Metadata;
using Microsoft.AspNetCore.Mvc;

namespace ERP.API.Controllers;

/// <summary>
/// Data for metadata-driven screens: one controller for every published screen, so a new
/// screen on any table needs no code. Mirrors /api/master's routes and payloads so the
/// existing list/form UI drives it unchanged. <c>?menu=</c> selects that menu's variant
/// (its overrides), exactly as for the screen definition.
/// </summary>
[ApiController]
[Route("api/ui")]
public class UiDataController : ControllerBase
{
    private readonly MetadataStore _store;
    private readonly UiResolver _resolver;
    private readonly UiDataEngine _engine;

    public UiDataController(MetadataStore store, UiResolver resolver, UiDataEngine engine)
    {
        _store = store;
        _resolver = resolver;
        _engine = engine;
    }

    [HttpGet("data/{scrId}/page")]
    public Task<IActionResult> Page(string scrId, [FromQuery] string? menu, [FromQuery] string? search,
        [FromQuery] int offset = 0, [FromQuery] int limit = 30, CancellationToken ct = default) =>
        Run(scrId, menu, (def, _, ctx) => _engine.PageAsync(def, ctx, search, offset, limit, ct), ct);

    [HttpGet("data/{scrId}/{id}")]
    public Task<IActionResult> Get(string scrId, string id, [FromQuery] string? menu, CancellationToken ct) =>
        Run(scrId, menu, (def, _, ctx) => _engine.GetAsync(def, ctx, id, ct), ct);

    /// <param name="dryRun">SuperAdmin only: run the whole save — triggers included — then roll it back.</param>
    [HttpPost("data/{scrId}")]
    public Task<IActionResult> Create(string scrId, [FromQuery] string? menu, [FromBody] Dictionary<string, JsonElement> body,
        [FromQuery] bool dryRun = false, CancellationToken ct = default) =>
        Run(scrId, menu, (def, _, ctx) => _engine.CreateAsync(def, ctx, body, DryRun(dryRun), ct), ct);

    [HttpPut("data/{scrId}/{id}")]
    public Task<IActionResult> Update(string scrId, string id, [FromQuery] string? menu, [FromBody] Dictionary<string, JsonElement> body,
        [FromQuery] bool dryRun = false, CancellationToken ct = default) =>
        Run(scrId, menu, (def, _, ctx) => _engine.UpdateAsync(def, ctx, id, body, DryRun(dryRun), ct), ct);

    private bool DryRun(bool asked) => asked && User.FindFirstValue("IsSuperAdmin") == "true";

    /// <summary>Runs a server action (UI_ACTION type PROC) on one stored row; returns the row as it now is.</summary>
    [HttpPost("data/{scrId}/{id}/actions/{actionId}")]
    public Task<IActionResult> RunAction(string scrId, string id, string actionId, [FromQuery] string? menu, CancellationToken ct) =>
        Run(scrId, menu, (def, _, ctx) => _engine.RunActionAsync(def, ctx, id, actionId, ct), ct);

    [HttpDelete("data/{scrId}/{id}")]
    public Task<IActionResult> Delete(string scrId, string id, [FromQuery] string? menu, CancellationToken ct) =>
        Run(scrId, menu, (def, _, ctx) => _engine.DeleteAsync(def, ctx, id, ct), ct);

    /// <summary>Options for a lookup field: <c>q</c> searches a big list, <c>value</c> fetches one option by its code; other query-string values feed the lookup's params.
    /// <c>pull=true</c> reads the field's line pull instead, <c>pull=refs</c> the documents its pull window may add.</summary>
    [HttpGet("lookup/{scrId}/{fieldId}")]
    public Task<IActionResult> Lookup(string scrId, string fieldId, [FromQuery] string? menu, [FromQuery] string? q,
        [FromQuery] string src = "main", [FromQuery] string? pull = null, CancellationToken ct = default)
    {
        var args = Request.Query.ToDictionary(kv => kv.Key, kv => (string?)kv.Value.ToString(), StringComparer.Ordinal);
        return Run(scrId, menu, (def, _, ctx) => _engine.LookupAsync(def, ctx, src, fieldId, q, args, ct, pull), ct);
    }

    private async Task<IActionResult> Run(string scrId, string? menu, Func<UiScreenDef, string, UiRequestCtx, Task<UiDataResult>> op, CancellationToken ct)
    {
        await _store.EnsureLoadedAsync(ct);
        if (!_store.TryGet(scrId, out var screen)) return NotFound($"Screen '{scrId}' is not published.");
        UiMenuLink? link = null;
        if (!string.IsNullOrEmpty(menu) && (link = screen.Def.Menus.FirstOrDefault(m => m.MenuId == menu)) is null)
            return BadRequest($"Menu '{menu}' does not open screen '{scrId}'.");

        var comp = User.FindFirstValue("CompCode");
        var group = User.FindFirstValue("GroupId");
        var resolved = _resolver.Resolve(screen, link, comp, group);
        // The menu's params (e.g. {"txnCode":"MRI"}) come from the published link, never from the client.
        var menuParams = link?.Params is { ValueKind: JsonValueKind.Object } mp
            ? mp.EnumerateObject().ToDictionary(p => p.Name, p => p.Value.ValueKind == JsonValueKind.String ? p.Value.GetString() : p.Value.GetRawText(), StringComparer.Ordinal)
            : null;
        var ctx = new UiRequestCtx(User.FindFirstValue(ClaimTypes.NameIdentifier), comp, group, User.FindFirstValue("ClientId"), menuParams);

        var result = await op(resolved.Def, resolved.ETag, ctx);
        return result.Status switch
        {
            204 => NoContent(),
            200 => Ok(result.Body),
            _ => StatusCode(result.Status, result.Body),
        };
    }
}
