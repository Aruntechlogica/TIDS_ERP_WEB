namespace ERP.Domain.Entities;

/// <summary>
/// Sales order header — OT_SO_HEAD. A transaction document, not a master:
/// SOH_SYS_ID is a generated number and the running totals are computed from the
/// lines, so this is served by SalesOrderController, not the master engine.
/// </summary>
public class OtSoHead
{
    public long SohSysId { get; set; }                     // SOH_SYS_ID — key (generated)
    public string SohCompCode { get; set; } = "";          // SOH_COMP_CODE
    public string SohTxnCode { get; set; } = "";           // SOH_TXN_CODE
    public long SohNo { get; set; }                        // SOH_NO — doc number (0 until numbering wired)
    public DateTime SohDt { get; set; }                    // SOH_DT
    public string SohRefFrom { get; set; } = "";           // SOH_REF_FROM — NOT NULL
    public string SohCustCode { get; set; } = "";          // SOH_CUST_CODE
    public string SohLocnCode { get; set; } = "";          // SOH_LOCN_CODE
    public string SohCurrCode { get; set; } = "";          // SOH_CURR_CODE
    public decimal SohExgeRate { get; set; }               // SOH_EXGE_RATE
    public DateTime SohDelDt { get; set; }                 // SOH_DEL_DT
    public string SohSmCode { get; set; } = "";            // SOH_SM_CODE
    public string? SohLpoNo { get; set; }                  // SOH_LPO_NO
    public string SohTermCode { get; set; } = "";          // SOH_TERM_CODE
    public decimal SohDiscPerc { get; set; }               // SOH_DISC_PERC
    public decimal SohFcDiscVal { get; set; }              // SOH_FC_DISC_VAL
    public string SohResAt { get; set; } = "N";            // SOH_RES_AT — NOT NULL
    public string SohAprStatus { get; set; } = "N";        // SOH_APR_STATUS — NOT NULL
    public string SohDivnCode { get; set; } = "";          // SOH_DIVN_CODE
    public string? SohRemark { get; set; }                 // SOH_REMARK
    public string? SohLcNo { get; set; }                   // SOH_LC_NO
    public DateTime? SohLpoDt { get; set; }                // SOH_LPO_DT
    public decimal? SohDocTotal { get; set; }              // SOH_DOC_TOTAL
    public decimal? SohLcNetTotal { get; set; }            // SOH_LC_NET_TOTAL
    public decimal? SohLcTaxTotal { get; set; }            // SOH_LC_TAX_TOTAL
    public decimal? SohLcGrossVal { get; set; }            // SOH_LC_GROSS_VAL
    public decimal? SohLcDiscVal { get; set; }             // SOH_LC_DISC_VAL

    // ── Denormalised customer / delivery address block ──
    // These mirror the customer master at the moment the SO is captured, so a
    // later master edit doesn't rewrite historical documents.
    public string? SohCustName { get; set; }               // SOH_CUST_NAME
    public string? SohCustAdd1 { get; set; }               // SOH_CUST_ADD_1
    public string? SohCustAdd2 { get; set; }               // SOH_CUST_ADD_2
    public string? SohCustAdd3 { get; set; }               // SOH_CUST_ADD_3
    public string? SohCustCouCode { get; set; }            // SOH_CUST_COU_CODE
    public string? SohCustAreCode { get; set; }            // SOH_CUST_ARE_CODE
    public string? SohCustCitCode { get; set; }            // SOH_CUST_CIT_CODE
    public long? SohCustPhonNo { get; set; }               // SOH_CUST_PHON_NO
    public string? SohDelAdd1 { get; set; }                // SOH_DEL_ADD_1
    public string? SohDelAdd2 { get; set; }                // SOH_DEL_ADD_2
    public string? SohDelAdd3 { get; set; }                // SOH_DEL_ADD_3

    // ── Audit ──
    public DateTime SohCrDt { get; set; }
    public string SohCrUid { get; set; } = "";
    public DateTime? SohUpdDt { get; set; }
    public string? SohUpdUid { get; set; }
}
