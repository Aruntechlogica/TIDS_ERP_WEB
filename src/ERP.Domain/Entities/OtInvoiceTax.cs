namespace ERP.Domain.Entities;

/// <summary>
/// Sales invoice tax line — OT_INVOICE_TAX. One row per taxed item line
/// (INVX_TYPE = 'I'), carrying the computed tax value for that line.
/// INVX_MAIN_ACNT_CODE is NOT NULL but has no source wired yet, so it is filled
/// with a placeholder (see InvoiceController) — marked TODO.
/// </summary>
public class OtInvoiceTax
{
    public long InvxSysId { get; set; }                    // INVX_SYS_ID — key (generated)
    public string InvxType { get; set; } = "I";            // INVX_TYPE — CHAR(1) NOT NULL ('I' = item)
    public long InvxInvhSysId { get; set; }                // INVX_INVH_SYS_ID — NOT NULL
    public long? InvxInviSysId { get; set; }               // INVX_INVI_SYS_ID — the line this tax belongs to
    public string InvxTaxCode { get; set; } = "";          // INVX_TAX_CODE — NOT NULL
    public decimal? InvxTaxPerc { get; set; }              // INVX_TAX_PERC
    public decimal InvxTaxVal { get; set; }                // INVX_TAX_VAL — NOT NULL
    public string InvxTaxAfterDisc { get; set; } = "Y";    // INVX_TAX_AFTER_DISC — CHAR(1) NOT NULL
    public decimal InvxLcVal { get; set; }                 // INVX_LC_VAL — NOT NULL
    public string InvxMainAcntCode { get; set; } = "";     // INVX_MAIN_ACNT_CODE — NOT NULL (placeholder, TODO)
    public string? InvxSubAcntCode { get; set; }           // INVX_SUB_ACNT_CODE
    public string? InvxDivnCode { get; set; }              // INVX_DIVN_CODE
    public string? InvxDeptCode { get; set; }              // INVX_DEPT_CODE
    public decimal? InvxTaxableAmt { get; set; }           // INVX_TAXABLE_AMT
    public string? InvxRevYn { get; set; }                 // INVX_REV_YN — default 'N'

    // ── Audit ──
    public DateTime InvxCrDt { get; set; }
    public string InvxCrUid { get; set; } = "";
    public DateTime? InvxUpdDt { get; set; }
    public string? InvxUpdUid { get; set; }
}
