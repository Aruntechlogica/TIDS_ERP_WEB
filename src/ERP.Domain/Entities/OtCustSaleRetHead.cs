namespace ERP.Domain.Entities;

/// <summary>
/// Sales / customer return header — OT_CUST_SALE_RET_HEAD. Sibling of
/// OT_INVOICE_HEAD: one screen (SalesReturn.tsx) serves every ADM_MENU leaf
/// whose MENU_TXN_TYPE = 'SARTN' (Credit Return [CRN], …). The menu's
/// MENU_TXN_CODE is stored in CSRH_TXN_CODE and titles the screen.
///
/// Deferred, matching the SalesInvoice pattern:
///   • CSRH_NO document numbering — 0 until wired via O_GEN_DOC_NO.
///   • CSRI_QTY_BU base-unit conversion — set equal to CSRI_QTY until UOM factor is available.
///   • Header / line discount — 0 until discount rules are wired.
///   • Tax IS supported through OT_CUST_SALE_RET_TAX but computation is deferred
///     (empty tax array) until the Invoice tax pipeline is ported.
/// </summary>
public class OtCustSaleRetHead
{
    public long CsrhSysId { get; set; }                    // CSRH_SYS_ID — key (SEQ_OT_CUST_SALE_RET_HEAD)
    public string CsrhCompCode { get; set; } = "";        // CSRH_COMP_CODE — NOT NULL
    public string? CsrhDivnCode { get; set; }             // CSRH_DIVN_CODE
    public string CsrhTxnCode { get; set; } = "";         // CSRH_TXN_CODE — NOT NULL, e.g. 'CRN'
    public long CsrhNo { get; set; }                       // CSRH_NO — doc number (0 until numbering wired)
    public DateTime CsrhDt { get; set; }                   // CSRH_DT — NOT NULL
    public DateTime CsrhAcntYearMth { get; set; }          // CSRH_ACNT_YEAR_MTH — first of doc month
    public string CsrhRefFrom { get; set; } = "DIR";      // CSRH_REF_FROM — NOT NULL ('DIR' = direct)
    public string? CsrhRefTxnCode { get; set; }           // CSRH_REF_TXN_CODE — source doc txn
    public int? CsrhRefNo { get; set; }                    // CSRH_REF_NO
    public long? CsrhRefSysId { get; set; }                // CSRH_REF_SYS_ID
    public string CsrhLocnCode { get; set; } = "";        // CSRH_LOCN_CODE — NOT NULL
    public string CsrhDelLocnCode { get; set; } = "";     // CSRH_DEL_LOCN_CODE — NOT NULL
    public string CsrhCustCode { get; set; } = "";        // CSRH_CUST_CODE — NOT NULL
    public string CsrhCurrCode { get; set; } = "";        // CSRH_CURR_CODE — NOT NULL
    public decimal CsrhExgeRate { get; set; }              // CSRH_EXGE_RATE — NOT NULL
    public decimal CsrhDiscPerc { get; set; }              // CSRH_DISC_PERC — NOT NULL
    public decimal CsrhFcDiscVal { get; set; }             // CSRH_FC_DISC_VAL — NOT NULL
    public string CsrhSmCode { get; set; } = "";          // CSRH_SM_CODE — NOT NULL
    public string? CsrhRemark { get; set; }               // CSRH_REMARK
    public int? CsrhStatus { get; set; }                   // CSRH_STATUS — NULL = editable, 2 = CONFIRMED (matches Invoice)
    public int? CsrhCosFinStatus { get; set; }             // CSRH_COS_FIN_STATUS
    public int? CsrhPrintStatus { get; set; }              // CSRH_PRINT_STATUS
    public string CsrhAprStatus { get; set; } = "N";      // CSRH_APR_STATUS — NOT NULL
    public string? CsrhThTranCode { get; set; }           // CSRH_TH_TRAN_CODE
    public long? CsrhThDocNo { get; set; }                 // CSRH_TH_DOC_NO
    public DateTime? CsrhThDocDt { get; set; }             // CSRH_TH_DOC_DT
    public string? CsrhCosThTranCode { get; set; }        // CSRH_COS_TH_TRAN_CODE
    public long? CsrhCosThDocNo { get; set; }              // CSRH_COS_TH_DOC_NO
    public DateTime? CsrhCosThDocDt { get; set; }          // CSRH_COS_TH_DOC_DT
    public string? CsrhAnnotation { get; set; }           // CSRH_ANNOTATION
    public string CsrhBoeFlag { get; set; } = "N";        // CSRH_BOE_FLAG — NOT NULL default 'N'
    public DateTime CsrhCrDt { get; set; }                 // CSRH_CR_DT — NOT NULL
    public string CsrhCrUid { get; set; } = "";           // CSRH_CR_UID — NOT NULL
    public DateTime? CsrhUpdDt { get; set; }               // CSRH_UPD_DT
    public string? CsrhUpdUid { get; set; }               // CSRH_UPD_UID
    public string? CsrhResCode { get; set; }              // CSRH_RES_CODE — return reason (OM_REASON)
    public decimal? CsrhDocTotal { get; set; }             // CSRH_DOC_TOTAL — default 0
    public int? CsrhAmdNo { get; set; }                    // CSRH_AMD_NO
    public string? CsrhCustRef { get; set; }              // CSRH_CUST_REF
    public string? CsrhDevDocYn { get; set; }             // CSRH_DEV_DOC_YN — default 'N'
    public string? CsrhTaxDocNo { get; set; }             // CSRH_TAX_DOC_NO
}
