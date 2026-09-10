using System;

namespace ERP.Domain.Entities;

/// <summary>
/// OT_GR_HEAD — Material Receipt Voucher header.
///
/// The MRV screen (menu code MRV) writes into these Goods-Receipt tables:
/// OT_GR_HEAD / OT_GR_ITEM / OT_GR_TAX / OT_GR_EXP. Layout mirrors the sales
/// invoice head — a document is either direct entry (GH_REF_FROM = 'D') or
/// pulled from a Purchase Order (REF = 'PO') or Shipment (REF = 'SI'), and
/// GH_STATUS goes 1 = Confirmed / 2 = Posted just like INVH_STATUS.
/// </summary>
public class OtGrHead
{
    public long GhSysId { get; set; }               // GH_SYS_ID
    public string GhCompCode { get; set; } = "";    // GH_COMP_CODE
    public string GhTxnCode { get; set; } = "";     // GH_TXN_CODE (e.g. MRV)
    public long GhNo { get; set; }                  // GH_NO
    public DateTime GhDt { get; set; }              // GH_DT
    public DateTime GhAcntYearMth { get; set; }     // GH_ACNT_YEAR_MTH

    // Reference block ("Local Purchase Info" tab).
    public string GhRefFrom { get; set; } = "";     // GH_REF_FROM ('D', 'PO', 'SI', …)
    public string? GhRefTxnCode { get; set; }       // GH_REF_TXN_CODE
    public int? GhRefNo { get; set; }               // GH_REF_NO
    public long? GhRefSysId { get; set; }           // GH_REF_SYS_ID

    // Parties + location.
    public string GhLocnCode { get; set; } = "";    // GH_LOCN_CODE
    public string GhSuppCode { get; set; } = "";    // GH_SUPP_CODE
    public string? GhSuppDelRef { get; set; }       // GH_SUPP_DEL_REF
    public string? GhSuppInvRef { get; set; }       // GH_SUPP_INV_REF (Invoice Reference)
    public DateTime? GhSuppInvDt { get; set; }      // GH_SUPP_INV_DT (Invoice Date)

    public string? GhCostingFlag { get; set; }      // GH_COSTING_FLAG
    public string? GhCurrCode { get; set; }         // GH_CURR_CODE
    public decimal? GhExgeRate { get; set; }        // GH_EXGE_RATE

    // Header-level discount.
    public decimal? GhDiscPerc { get; set; }        // GH_DISC_PERC
    public decimal? GhFcDiscVal { get; set; }       // GH_FC_DISC_VAL

    public string? GhRemark { get; set; }           // GH_REMARK

    // Workflow state — same convention as INVH_STATUS.
    public int? GhStatus { get; set; }              // GH_STATUS
    public string? GhAprStatus { get; set; }        // GH_APR_STATUS (default 'N')
    public int? GhPrintStatus { get; set; }         // GH_PRINT_STATUS

    // TH block (linked GL voucher).
    public string? GhThTranCode { get; set; }       // GH_TH_TRAN_CODE
    public int? GhThDocNo { get; set; }             // GH_TH_DOC_NO
    public DateTime? GhThDocDt { get; set; }        // GH_TH_DOC_DT

    public string? GhAnnotation { get; set; }       // GH_ANNOTATION
    public string? GhMainAcntCode { get; set; }     // GH_MAIN_ACNT_CODE
    public string? GhSubAcntCode { get; set; }      // GH_SUB_ACNT_CODE
    public string? GhDivnCode { get; set; }         // GH_DIVN_CODE
    public string? GhDeptCode { get; set; }         // GH_DEPT_CODE
    public string GhBoeFlag { get; set; } = "N";    // GH_BOE_FLAG (default 'N')

    public DateTime GhCrDt { get; set; }            // GH_CR_DT
    public string GhCrUid { get; set; } = "";       // GH_CR_UID
    public DateTime? GhUpdDt { get; set; }          // GH_UPD_DT
    public string? GhUpdUid { get; set; }           // GH_UPD_UID

    public string? GhBthStatus { get; set; }        // GH_BTH_STATUS
    public string? GhNtLocnCode { get; set; }       // GH_NT_LOCN_CODE
    public decimal? GhDocTotal { get; set; }        // GH_DOC_TOTAL
    public decimal? GhCustomsDeposit { get; set; }  // GH_CUSTOMS_DEPOSIT (default 0)
    public int? GhEntryPrintStatus { get; set; }    // GH_ENTRY_PRINT_STATUS
    public decimal? GhCustomsDeclaration { get; set; } // GH_CUSTOMS_DECLARATION
}
