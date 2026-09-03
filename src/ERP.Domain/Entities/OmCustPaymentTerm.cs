namespace ERP.Domain.Entities;

/// <summary>Customer → payment-term / pay-type attachment — OM_CUST_PAYMENT_TERM.
/// One row per (customer, company, division) pointing at a term/pay-type code
/// in CPT_TERM_CODE. CPT_SYS_ID is an Oracle IDENTITY column; CLIENT_IDENTIFIER
/// is filled by a DB trigger, so both are left unmapped here — the master
/// controller assigns CPT_SYS_ID as MAX+1 for the master-registry flow.</summary>
public class OmCustPaymentTerm
{
    public long CptSysId { get; set; }                          // CPT_SYS_ID — key
    public string CptCustCode { get; set; } = string.Empty;     // CPT_CUST_CODE — NOT NULL
    public string? CptCompCode { get; set; }                    // CPT_COMP_CODE
    public string? CptDivnCode { get; set; }                    // CPT_DIVN_CODE
    public string CptTermCode { get; set; } = string.Empty;     // CPT_TERM_CODE — NOT NULL
    public string? CptFrzFlag { get; set; }                     // CPT_FRZ_FLAG — DEFAULT 'N'
    public System.DateTime? CptCrDt { get; set; }               // CPT_CR_DT
    public string? CptCrUid { get; set; }                       // CPT_CR_UID
    public string? CptUpdUid { get; set; }
    public System.DateTime? CptUpdDt { get; set; }
}
