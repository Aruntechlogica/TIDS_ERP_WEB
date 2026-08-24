namespace ERP.Domain.Entities;

/// <summary>Supplier category master — OM_SUPP_CATEGORY.</summary>
public class OmSuppCategory
{
    public string ScCode { get; set; } = string.Empty;      // SC_CODE — key
    public string ScName { get; set; } = string.Empty;      // SC_NAME — NOT NULL
    public string ScShortName { get; set; } = string.Empty; // SC_SHORT_NAME — NOT NULL
    public string? ScFrzFlag { get; set; }                  // SC_FRZ_FLAG — NOT NULL, default 'N'

    // ── Audit (SC_CR_UID / SC_CR_DT are NOT NULL) ──
    public string? ScCrUid { get; set; }
    public DateTime? ScCrDt { get; set; }
    public string? ScUpdUid { get; set; }
    public DateTime? ScUpdDt { get; set; }
}
