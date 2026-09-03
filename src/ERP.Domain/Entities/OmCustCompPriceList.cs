namespace ERP.Domain.Entities;

/// <summary>Customer × company → price-list attachment — OM_CUST_COMP_PRICE_LIST.
/// One row per (customer, company, price list). CCPR_SYS_ID is an Oracle IDENTITY
/// column; CLIENT_IDENTIFIER is set by a DB trigger, so both are left unmapped —
/// the master controller assigns CCPR_SYS_ID as MAX+1 for the generic flow.</summary>
public class OmCustCompPriceList
{
    public long CcprSysId { get; set; }                         // CCPR_SYS_ID — key
    public string? CcprCompCode { get; set; }                   // CCPR_COMP_CODE
    public string? CcprCustCode { get; set; }                   // CCPR_CUST_CODE
    public string? CcprPlCode { get; set; }                     // CCPR_PL_CODE
    public string? CcprFrzFlag { get; set; }                    // CCPR_FRZ_FLAG
    public string? CcprCrUid { get; set; }
    public System.DateTime? CcprCrDt { get; set; }
    public string? CcprUpdUid { get; set; }
    public System.DateTime? CcprUpdDt { get; set; }
}
