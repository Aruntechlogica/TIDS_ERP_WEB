using System;

namespace ERP.Domain.Entities;

/// <summary>
/// OT_GR_EXP — expense allocation lines for a Material Receipt Voucher
/// ("Expense" tab). Freight / clearing / duty entered per code and
/// allocated across items by <see cref="GeAllocBy"/> (typically 'V' by
/// value or 'Q' by qty).
/// </summary>
public class OtGrExp
{
    public long GeSysId { get; set; }               // GE_SYS_ID
    public long GeGhSysId { get; set; }             // GE_GH_SYS_ID
    public string GeExpCode { get; set; } = "";     // GE_EXP_CODE
    public string GeAllocBy { get; set; } = "V";    // GE_ALLOC_BY (V | Q | …)
    public string GeCurrCode { get; set; } = "";    // GE_CURR_CODE
    public decimal GeExgeRate { get; set; }         // GE_EXGE_RATE
    public decimal GePerc { get; set; }             // GE_PERC
    public decimal GeLcVal { get; set; }            // GE_LC_VAL
    public decimal GeFcVal { get; set; }            // GE_FC_VAL
    public string? GeMainAcntCode { get; set; }     // GE_MAIN_ACNT_CODE
    public string? GeSubAcntCode { get; set; }      // GE_SUB_ACNT_CODE
    public string? GeDeptCode { get; set; }         // GE_DEPT_CODE
    public string? GeDivnCode { get; set; }         // GE_DIVN_CODE

    public DateTime GeCrDt { get; set; }            // GE_CR_DT
    public string GeCrUid { get; set; } = "";       // GE_CR_UID
    public DateTime? GeUpdDt { get; set; }          // GE_UPD_DT
    public string? GeUpdUid { get; set; }           // GE_UPD_UID

    public string? GeTaxCode { get; set; }          // GE_TAX_CODE
    public string? GeInvNo { get; set; }            // GE_INV_NO
    public DateTime? GeInvDt { get; set; }          // GE_INV_DT
    public string? GeTrnNo { get; set; }            // GE_TRN_NO
    public string? GeTrnEntity { get; set; }        // GE_TRN_ENTITY
}
