using System;

namespace ERP.Domain.Entities;

/// <summary>
/// OT_GR_TAX — per-line tax breakdown for a Material Receipt Voucher,
/// written by the DB trigger from TIDS_TAX_CALCULATE. Same shape as
/// OT_INVOICE_TAX with a different key prefix (GRX_*).
/// </summary>
public class OtGrTax
{
    public long GrxSysId { get; set; }              // GRX_SYS_ID
    public string GrxType { get; set; } = "I";      // GRX_TYPE ('I' = item, 'E' = expense)
    public long GrxGhSysId { get; set; }            // GRX_GH_SYS_ID
    public long? GrxGiSysId { get; set; }           // GRX_GI_SYS_ID
    public string GrxTaxCode { get; set; } = "";    // GRX_TAX_CODE
    public decimal? GrxTaxPerc { get; set; }        // GRX_TAX_PERC
    public decimal GrxTaxVal { get; set; }          // GRX_TAX_VAL
    public string GrxTaxAfterDisc { get; set; } = "N"; // GRX_TAX_AFTER_DISC
    public decimal GrxLcVal { get; set; }           // GRX_LC_VAL
    public string GrxMainAcntCode { get; set; } = ""; // GRX_MAIN_ACNT_CODE
    public string? GrxSubAcntCode { get; set; }     // GRX_SUB_ACNT_CODE
    public string? GrxDivnCode { get; set; }        // GRX_DIVN_CODE
    public string? GrxDeptCode { get; set; }        // GRX_DEPT_CODE

    public DateTime GrxCrDt { get; set; }           // GRX_CR_DT
    public string GrxCrUid { get; set; } = "";      // GRX_CR_UID
    public DateTime? GrxUpdDt { get; set; }         // GRX_UPD_DT
    public string? GrxUpdUid { get; set; }          // GRX_UPD_UID

    public decimal? GrxTaxableAmt { get; set; }     // GRX_TAXABLE_AMT
    public double? GrxExchRate { get; set; }        // GRX_EXCH_RATE
    public double? GrxFcTaxVal { get; set; }        // GRX_FC_TAX_VAL
    public double? GrxLcTaxVal { get; set; }        // GRX_LC_TAX_VAL
    public double? GrxItUnitSelPrice { get; set; }  // GRX_IT_UNIT_SEL_PRICE
    public string? GrxCalcType { get; set; }        // GRX_CALC_TYPE
    public string? GrxGroup { get; set; }           // GRX_GROUP
    public string? GrxRevMainAcntCode { get; set; } // GRX_REV_MAIN_ACNT_CODE
    public string? GrxRevSubAcntCode { get; set; }  // GRX_REV_SUB_ACNT_CODE
    public string GrxRevYn { get; set; } = "N";     // GRX_REV_YN (default 'N')
}
