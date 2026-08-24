namespace ERP.Domain.Entities;

/// <summary>Item group ↔ company/division mapping child — OM_ITEM_GROUP_DIVISION.</summary>
public class OmItemGroupDivision
{
    public string IgdCode { get; set; } = string.Empty;     // IGD_CODE — key part → OM_ITEM_GROUP
    public string IgdCompCode { get; set; } = string.Empty; // IGD_COMP_CODE — key part
    public string IgdDivnCode { get; set; } = string.Empty; // IGD_DIVN_CODE — key part
    public string? IgdFrzFlag { get; set; }                 // IGD_FRZ_FLAG — NOT NULL, default 'N'
    public string? IgdDftFlag { get; set; }                 // IGD_DFT_FLAG — default flag

    // ── Audit (IGD_CR_UID / IGD_CR_DT are NOT NULL) ──
    public string? IgdCrUid { get; set; }
    public DateTime? IgdCrDt { get; set; }
    public string? IgdUpdUid { get; set; }
    public DateTime? IgdUpdDt { get; set; }
}
