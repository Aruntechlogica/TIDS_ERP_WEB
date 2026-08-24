namespace ERP.Domain.Entities;

/// <summary>Item type master — OM_ITEM_TYPE (audit uses IT_MOD_* for updates).</summary>
public class OmItemType
{
    public string ItCode { get; set; } = string.Empty;   // IT_CODE — key
    public string? ItName { get; set; }                  // IT_NAME
    public string? ItShortName { get; set; }             // IT_SHORT_NAME
    public string? ItFrzFlag { get; set; }               // IT_FRZ_FLAG

    // ── Audit (create = IT_CR_*, update = IT_MOD_*) ──
    public string? ItCrUid { get; set; }
    public DateTime? ItCrDt { get; set; }
    public string? ItModUid { get; set; }
    public DateTime? ItModDt { get; set; }
}
