namespace ERP.Domain.Entities;

/// <summary>Item group master — OM_ITEM_GROUP.</summary>
public class OmItemGroup
{
    public string IgCode { get; set; } = string.Empty;      // IG_CODE — key
    public string IgName { get; set; } = string.Empty;      // IG_NAME — NOT NULL
    public string IgShortName { get; set; } = string.Empty; // IG_SHORT_NAME — NOT NULL
    public string? IgCompCode { get; set; }                 // IG_COMP_CODE
    public string? IgDivnCode { get; set; }                 // IG_DIVN_CODE
    public string? IgFrzFlag { get; set; }                  // IG_FRZ_FLAG — NOT NULL, default 'N'

    // ── Audit (IG_CR_UID / IG_CR_DT are NOT NULL) ──
    public string? IgCrUid { get; set; }
    public DateTime? IgCrDt { get; set; }
    public string? IgUpdUid { get; set; }
    public DateTime? IgUpdDt { get; set; }
}
