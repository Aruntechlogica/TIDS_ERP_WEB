namespace ERP.Domain.Entities;

/// <summary>Supplier payment-term child — OM_SUPP_TERM (keyed by supplier + term code).</summary>
public class OmSuppTerm
{
    public string StSuppCode { get; set; } = string.Empty; // ST_SUPP_CODE — key part
    public string StTermCode { get; set; } = string.Empty; // ST_TERM_CODE — key part → OM_TERM
    public string? StFrzFlag { get; set; }                 // ST_FRZ_FLAG — NOT NULL, default 'N'

    // ── Audit (ST_CR_UID / ST_CR_DT are NOT NULL) ──
    public string? StCrUid { get; set; }
    public DateTime? StCrDt { get; set; }
    public string? StUpdUid { get; set; }
    public DateTime? StUpdDt { get; set; }
}
