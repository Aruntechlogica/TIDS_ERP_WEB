namespace ERP.Domain.Entities;

/// <summary>
/// Divisions a salesman is assigned to within a company (OM_SALESMAN_COMP_DIVN),
/// keyed by salesman + company + division. A child of OM_SALESMAN_COMP.
/// </summary>
public class OmSalesmanCompDivn
{
    public string SmcdCode { get; set; } = string.Empty;      // SMCD_CODE — salesman
    public string SmcdCompCode { get; set; } = string.Empty;  // SMCD_COMP_CODE
    public string SmcdDivnCode { get; set; } = string.Empty;  // SMCD_DIVN_CODE
    public string? SmcdFrzFlag { get; set; }                  // SMCD_FRZ_FLAG — NOT NULL
    public DateTime? SmcdFrzFlagDt { get; set; }              // SMCD_FRZ_FLAG_DT

    // ── Audit (SMCD_CR_DT / SMCD_CR_UID are NOT NULL) ──
    public DateTime? SmcdCrDt { get; set; }
    public string? SmcdCrUid { get; set; }
    public string? SmcdUpdUid { get; set; }
    public DateTime? SmcdUpdDt { get; set; }
}
