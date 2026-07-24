namespace ERP.Domain.Entities;

/// <summary>
/// Companies a salesman is assigned to (OM_SALESMAN_COMP), keyed by
/// salesman + company. A child of OM_SALESMAN.
/// </summary>
public class OmSalesmanComp
{
    public string SmcCode { get; set; } = string.Empty;      // SMC_CODE — salesman
    public string SmcCompCode { get; set; } = string.Empty;  // SMC_COMP_CODE
    public string? SmcFrzFlag { get; set; }                  // SMC_FRZ_FLAG — NOT NULL

    // ── Audit (SMC_CR_DT / SMC_CR_UID are NOT NULL) ──
    public DateTime? SmcCrDt { get; set; }
    public string? SmcCrUid { get; set; }
    public string? SmcUpdUid { get; set; }
    public DateTime? SmcUpdDt { get; set; }
}
