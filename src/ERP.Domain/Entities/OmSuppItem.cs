namespace ERP.Domain.Entities;

/// <summary>Supplier ↔ item child — OM_SUPP_ITEM. Keyed by supplier + item + company
/// + uom + effective-from date.</summary>
public class OmSuppItem
{
    public string SiSuppCode { get; set; } = string.Empty;  // SI_SUPP_CODE — key part
    public string SiItemCode { get; set; } = string.Empty;  // SI_ITEM_CODE — key part
    public string SiCompCode { get; set; } = string.Empty;  // SI_COMP_CODE — key part, NOT NULL
    public string SiUomCode { get; set; } = string.Empty;   // SI_UOM_CODE — key part, NOT NULL
    public DateTime SiEffFrmDt { get; set; }                // SI_EFF_FRM_DT — key part, NOT NULL
    public DateTime? SiEffToDt { get; set; }                // SI_EFF_TO_DT
    public decimal? SiPerc { get; set; }                    // SI_PERC
    public decimal? SiRate { get; set; }                    // SI_RATE — default 0
    public string? SiSuppItemCode { get; set; }             // SI_SUPP_ITEM_CODE
    public string? SiBarCode { get; set; }                  // SI_BAR_CODE
    public string? SiFrzFlag { get; set; }                  // SI_FRZ_FLAG

    // ── Audit (SI_CR_UID / SI_CR_DT are NOT NULL) ──
    public string? SiCrUid { get; set; }
    public DateTime? SiCrDt { get; set; }
    public string? SiUpdUid { get; set; }
    public DateTime? SiUpdDt { get; set; }
}
