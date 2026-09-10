namespace ERP.Domain.Entities;

/// <summary>Sales return tax line — OT_CUST_SALE_RET_TAX. One row per taxed line
/// (CSRX_TYPE = 'I'). Written but not currently computed by SalesReturnController;
/// port InvoiceController.BuildLinesAsync tax logic when ready.</summary>
public class OtCustSaleRetTax
{
    public long CsrxSysId { get; set; }                    // CSRX_SYS_ID — key
    public string CsrxType { get; set; } = "I";           // CSRX_TYPE — NOT NULL
    public long CsrxCsrhSysId { get; set; }                // CSRX_CSRH_SYS_ID — NOT NULL
    public long? CsrxCsriSysId { get; set; }               // CSRX_CSRI_SYS_ID
    public string CsrxTaxCode { get; set; } = "";         // CSRX_TAX_CODE — NOT NULL
    public decimal? CsrxTaxPerc { get; set; }              // CSRX_TAX_PERC
    public decimal CsrxTaxVal { get; set; }                // CSRX_TAX_VAL — NOT NULL
    public string CsrxTaxAfterDisc { get; set; } = "Y";   // CSRX_TAX_AFTER_DISC — NOT NULL
    public decimal CsrxLcVal { get; set; }                 // CSRX_LC_VAL — NOT NULL
    public string CsrxMainAcntCode { get; set; } = "";    // CSRX_MAIN_ACNT_CODE — NOT NULL (placeholder)
    public string? CsrxSubAcntCode { get; set; }          // CSRX_SUB_ACNT_CODE
    public string? CsrxDivnCode { get; set; }             // CSRX_DIVN_CODE
    public string? CsrxDeptCode { get; set; }             // CSRX_DEPT_CODE
    public decimal? CsrxTaxableAmt { get; set; }           // CSRX_TAXABLE_AMT
    public string? CsrxRevYn { get; set; }                // CSRX_REV_YN — default 'N'

    // ── Audit ──
    public DateTime CsrxCrDt { get; set; }
    public string CsrxCrUid { get; set; } = "";
    public DateTime? CsrxUpdDt { get; set; }
    public string? CsrxUpdUid { get; set; }
}
