namespace ERP.Domain.Entities;

/// <summary>Customer's per-company credit limit — OM_CUST_COMP. Child of OM_CUSTOMER.</summary>
public class OmCustComp
{
    public string CcoCustCode { get; set; } = string.Empty;  // CCO_CUST_CODE
    public string CcoCompCode { get; set; } = string.Empty;  // CCO_COMP_CODE
    public decimal? CcoCreditLimit { get; set; }             // CCO_CREDIT_LIMIT — NOT NULL
    public decimal? CcoCreditUsed { get; set; }              // CCO_CREDIT_USED
    public string? CcoFrzFlag { get; set; }                  // CCO_FRZ_FLAG — NOT NULL

    // ── Audit ──
    public string? CcoCrUid { get; set; }
    public DateTime? CcoCrDt { get; set; }
    public string? CcoUpdUid { get; set; }
    public DateTime? CcoUpdDt { get; set; }
    // CCO_SYS_ID is set by a trigger/sequence; left unmapped.
}
