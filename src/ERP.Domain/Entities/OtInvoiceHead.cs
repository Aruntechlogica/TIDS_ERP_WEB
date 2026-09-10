namespace ERP.Domain.Entities;

/// <summary>
/// Sales invoice header — OT_INVOICE_HEAD. A transaction document, not a master:
/// INVH_SYS_ID is a generated number and the running totals are computed from the
/// lines, so this is served by InvoiceController, not the master engine.
///
/// One screen (SalesInvoice.tsx) serves every ADM_MENU leaf whose MENU_TXN_TYPE is
/// 'INV' — Credit, Cash, Wholesale, Export, Sampling, Delivery Note, Debit Note,
/// Service, … — distinguished by INVH_TXN_CODE (= the menu's MENU_TXN_CODE).
///
/// Following the SalesOrder convention, a few values are deferred with safe
/// placeholders (each marked TODO): INVH_NO document numbering, base-unit
/// conversion (INVI_QTY_BU = INVI_QTY) and INVX_MAIN_ACNT_CODE (no tax-GL source
/// wired). Tax itself IS computed and written — see InvoiceController.
/// </summary>
public class OtInvoiceHead
{
    public long InvhSysId { get; set; }                    // INVH_SYS_ID — key (generated)
    public string InvhCompCode { get; set; } = "";         // INVH_COMP_CODE
    public string InvhDivnCode { get; set; } = "";         // INVH_DIVN_CODE
    public string InvhTxnCode { get; set; } = "";          // INVH_TXN_CODE — from the menu's MENU_TXN_CODE
    public long InvhNo { get; set; }                       // INVH_NO — doc number (0 until numbering wired)
    public DateTime InvhDt { get; set; }                   // INVH_DT
    public DateTime InvhAcntYearMth { get; set; }          // INVH_ACNT_YEAR_MTH — first day of the doc month
    public string InvhRefFrom { get; set; } = "";          // INVH_REF_FROM — NOT NULL ('DIR' = direct entry)
    public string? InvhRefTxnCode { get; set; }            // INVH_REF_TXN_CODE — source document txn code
    public int? InvhRefNo { get; set; }                    // INVH_REF_NO — source document number
    public string InvhLocnCode { get; set; } = "";         // INVH_LOCN_CODE
    public string InvhDelLocnCode { get; set; } = "";      // INVH_DEL_LOCN_CODE
    public string InvhSmCode { get; set; } = "";           // INVH_SM_CODE
    public string InvhCustCode { get; set; } = "";         // INVH_CUST_CODE
    public string InvhType { get; set; } = "CR";           // INVH_TYPE — CHAR(2) NOT NULL
    public string InvhTermCode { get; set; } = "";         // INVH_TERM_CODE
    public string InvhCurrCode { get; set; } = "";         // INVH_CURR_CODE
    public decimal InvhExgeRate { get; set; }              // INVH_EXGE_RATE
    public decimal InvhDiscPerc { get; set; }              // INVH_DISC_PERC
    public decimal InvhFcDiscVal { get; set; }             // INVH_FC_DISC_VAL
    public string InvhDntofollowFlag { get; set; } = "N";  // INVH_DNTOFOLLOW_FLAG — NOT NULL
    public string InvhAprStatus { get; set; } = "N";       // INVH_APR_STATUS — NOT NULL
    public int? InvhStatus { get; set; }                  // INVH_STATUS — NULL = unconfirmed/editable, 2 = CONFIRMED (via PROC_TIDS_OPR_CONFIRM). Any non-null value locks edits (item trigger OT_INVOICE_ITEM_TRG03)
    public int? InvhPrintStatus { get; set; }             // INVH_PRINT_STATUS — NULL = never printed; non-null locks edits when the txn's MODPRNYN = 'N'.
    public string InvhCinFlag { get; set; } = "N";         // INVH_CIN_FLAG — NOT NULL
    public string? InvhLpoNo { get; set; }                 // INVH_LPO_NO
    public DateTime? InvhLpoDt { get; set; }               // INVH_LPO_DT
    public DateTime? InvhDelDt { get; set; }               // INVH_DEL_DT — delivery date
    public string? InvhRemark { get; set; }                // INVH_REMARK
    public string? InvhCustName { get; set; }              // INVH_CUST_NAME
    public string? InvhCustPhone { get; set; }             // INVH_CUST_PHONE
    public string? InvhDeptCode { get; set; }              // INVH_DEPT_CODE

    // ── Customer address (Customer Info tab) ──
    public string? InvhCustAdd1 { get; set; }              // INVH_CUST_ADD_1
    public string? InvhCustAdd2 { get; set; }              // INVH_CUST_ADD_2
    public string? InvhCustAdd3 { get; set; }              // INVH_CUST_ADD_3
    public string? InvhCustCouCode { get; set; }           // INVH_CUST_COU_CODE
    public string? InvhCustCitCode { get; set; }           // INVH_CUST_CIT_CODE
    public string? InvhCustAreCode { get; set; }           // INVH_CUST_ARE_CODE

    // ── Delivery address (Delivery Address Info tab) ──
    public string? InvhDelCustName { get; set; }           // INVH_DEL_CUST_NAME
    public string? InvhDelAdd1 { get; set; }               // INVH_DEL_ADD_1
    public string? InvhDelAdd2 { get; set; }               // INVH_DEL_ADD_2
    public string? InvhDelAdd3 { get; set; }               // INVH_DEL_ADD_3
    public string? InvhDelCouCode { get; set; }            // INVH_DEL_COU_CODE
    public string? InvhDelCitCode { get; set; }            // INVH_DEL_CIT_CODE
    public string? InvhDelAreCode { get; set; }            // INVH_DEL_ARE_CODE
    public decimal? InvhDocTotal { get; set; }             // INVH_DOC_TOTAL — net of lines
    public decimal? InvhTotTax { get; set; }               // INVH_TOT_TAX
    public decimal? InvhTotIncTax { get; set; }            // INVH_TOT_INC_TAX
    public decimal? InvhRoundOff { get; set; }             // INVH_ROUND_OFF
    public string? InvhRoundOffYn { get; set; }            // INVH_ROUND_OFF_YN

    // ── Audit ──
    public DateTime InvhCrDt { get; set; }
    public string InvhCrUid { get; set; } = "";
    public DateTime? InvhUpdDt { get; set; }
    public string? InvhUpdUid { get; set; }
}
