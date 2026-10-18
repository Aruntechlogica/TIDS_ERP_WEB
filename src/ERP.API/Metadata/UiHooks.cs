using System.Text.Json;
using System.Text.RegularExpressions;
using ERP.Application.Common.Interfaces;

namespace ERP.API.Metadata;

/// <summary>Everything a hook may look at while a metadata screen loads or saves a row.</summary>
public sealed record UiHookContext(UiScreenDef Screen, ISqlQuery Sql, string? UserId, string? CompCode, bool IsNew);

/// <summary>
/// The escape hatch for logic metadata can't express. A screen names its hook in
/// UI_SCREEN.SCR_HOOK; the name must match a registered implementation's <see cref="Name"/>
/// (UiCompiler checks it), so the database can only ever choose among code that exists.
/// Hooks run inside the save transaction and see the raw request body.
/// </summary>
public interface IScreenHook
{
    string Name { get; }

    /// <summary>Reject the save before anything is written. Return null to allow it.</summary>
    Task<UiFieldError?> ValidateAsync(UiHookContext ctx, IReadOnlyDictionary<string, JsonElement> body) => Task.FromResult<UiFieldError?>(null);

    /// <summary>Add values the form shows that don't live in the screen's table.</summary>
    Task OnLoadAsync(UiHookContext ctx, IDictionary<string, object?> row) => Task.CompletedTask;

    /// <summary>Write anything beyond the main row (same transaction). Return an error to roll back.</summary>
    Task<UiFieldError?> AfterSaveAsync(UiHookContext ctx, IReadOnlyDictionary<string, object?> saved) => Task.FromResult<UiFieldError?>(null);
}

/// <summary>A save problem, tied to a field id when it can be (shown under that input).</summary>
public sealed record UiFieldError(string? Field, string Message);

/// <summary>
/// Item master: OM_ITEM.ITEM_CODE must not contain any whitespace — the web port of
/// TRG_ITEM_CODE_SPACE_CHECK, same message as MasterController. Checked on the raw value,
/// before trimming would silently change the code the user typed.
/// </summary>
public sealed partial class ItemCodeHook : IScreenHook
{
    public string Name => "item";

    [GeneratedRegex(@"\s")]
    private static partial Regex Whitespace();

    public Task<UiFieldError?> ValidateAsync(UiHookContext ctx, IReadOnlyDictionary<string, JsonElement> body)
    {
        if (ctx.IsNew && body.TryGetValue("itemCode", out var v) && v.ValueKind == JsonValueKind.String
            && Whitespace().IsMatch(v.GetString() ?? ""))
            return Task.FromResult<UiFieldError?>(new UiFieldError("itemCode", "Space is not allowed for item code"));
        return Task.FromResult<UiFieldError?>(null);
    }
}
