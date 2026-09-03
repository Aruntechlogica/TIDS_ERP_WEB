namespace ERP.Domain.Entities;

/// <summary>Currencies attached to a sub-account — FM_SUB_CURR. Used from the
/// customer master to list the currencies a customer can transact in
/// (SCURR_SUB_ACNT_CODE = customer's sub-account, which mirrors CUST_CODE).
/// SCURR_SYS_ID is a server-generated surrogate key (MAX+1).</summary>
public class FmSubCurr
{
    public long ScurrSysId { get; set; }                        // SCURR_SYS_ID — key
    public string? ScurrCurrCode { get; set; }                  // SCURR_CURR_CODE — DEFAULT 'AED'
    public string? ScurrSubAcntCode { get; set; }               // SCURR_SUB_ACNT_CODE
    public string ScurrCrUid { get; set; } = string.Empty;      // SCURR_CR_UID — NOT NULL
    public System.DateTime ScurrCrDt { get; set; }              // SCURR_CR_DT — NOT NULL
    public string? ScurrUpdUid { get; set; }
    public System.DateTime? ScurrUpdDt { get; set; }
    public int? ScurrRowVer { get; set; }
    public string? ScurrFrzFlag { get; set; }                   // SCURR_FRZ_FLAG
}
