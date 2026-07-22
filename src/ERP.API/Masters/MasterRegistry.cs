using System;
using System.Collections.Generic;
using ERP.Domain.Entities;

namespace ERP.API.Masters;

/// <summary>
/// A single field on a master, described enough for the generic engine to read/write it
/// without knowing the concrete entity. Names are CLR property names on <see cref="MasterDef.EntityType"/>;
/// the actual Oracle column mapping is left to EF (ToTable/HasColumnName in ERPDbContext), so identifiers
/// never come from the client.
/// </summary>
public sealed class MasterField
{
    public MasterField(string prop, bool editable = true, bool isYnFlag = false, bool isNumeric = false)
    {
        Prop = prop;
        Editable = editable;
        IsYnFlag = isYnFlag;
        IsNumeric = isNumeric;
    }

    /// <summary>CLR property name on the entity.</summary>
    public string Prop { get; }

    /// <summary>False for the primary key on update (set once, at create).</summary>
    public bool Editable { get; }

    /// <summary>Stored as Oracle 'Y'/'N'; surfaced to the client as a bool.</summary>
    public bool IsYnFlag { get; }

    /// <summary>Numeric column (int/decimal) — parsed from JSON accordingly.</summary>
    public bool IsNumeric { get; }
}

/// <summary>
/// Everything the generic <c>MasterController</c> needs to serve one master screen.
/// </summary>
public sealed class MasterDef
{
    public required Type EntityType { get; init; }

    /// <summary>CLR property that is the primary key (e.g. "CompCode").</summary>
    public required string KeyProp { get; init; }

    /// <summary>CLR property used for the human-readable label / default ordering.</summary>
    public required string DisplayProp { get; init; }

    /// <summary>All fields the API round-trips (including the key).</summary>
    public required IReadOnlyList<MasterField> Fields { get; init; }

    // ── Optional audit columns, stamped from the current user on write. Null when the table has none. ──
    public string? CreatedByProp { get; init; }
    public string? CreatedAtProp { get; init; }
    public string? UpdatedByProp { get; init; }
    public string? UpdatedAtProp { get; init; }

    /// <summary>The ADM_MENU id this master is reached through — reserved for per-menu permission checks.</summary>
    public string? MenuId { get; init; }
}

/// <summary>
/// The whitelist of masters the generic engine will serve. Add an entry here (plus a frontend config and a
/// menu → route mapping) to light up a new master screen — no new controller or component required.
/// </summary>
public static class MasterRegistry
{
    public static readonly IReadOnlyDictionary<string, MasterDef> Defs =
        new Dictionary<string, MasterDef>(StringComparer.OrdinalIgnoreCase)
        {
            // ── Company (FM_COMPANY) — the legacy company master behind the company switcher. ──
            ["company"] = new MasterDef
            {
                EntityType = typeof(FmCompany),
                KeyProp = nameof(FmCompany.CompCode),
                DisplayProp = nameof(FmCompany.CompName),
                Fields = new[]
                {
                    new MasterField(nameof(FmCompany.CompCode), editable: false),
                    new MasterField(nameof(FmCompany.CompName)),
                    new MasterField(nameof(FmCompany.CompShortName)),
                    new MasterField(nameof(FmCompany.CompNameInAr)),
                    new MasterField(nameof(FmCompany.CompAdd1)),
                    new MasterField(nameof(FmCompany.CompVatNo)),
                    new MasterField(nameof(FmCompany.CompBackgndColor)),
                    new MasterField(nameof(FmCompany.CompFrzFlag), isYnFlag: true),
                },
            },
        };

    public static bool TryGet(string key, out MasterDef def)
    {
        if (Defs.TryGetValue(key, out var found))
        {
            def = found;
            return true;
        }
        def = null!;
        return false;
    }
}
