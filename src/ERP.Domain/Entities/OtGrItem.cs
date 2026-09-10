using System;

namespace ERP.Domain.Entities;

/// <summary>
/// OT_GR_ITEM — one item line on a Material Receipt Voucher.
///
/// Ship quantity captures what the supplier's paperwork claimed; Qty captures
/// what was actually received. QtyBu is the base-unit equivalent from
/// FN_GET_QTY_BU, same rule as the invoice / SO / SR grids.
/// </summary>
public class OtGrItem
{
    public long GiSysId { get; set; }               // GI_SYS_ID
    public long GiGhSysId { get; set; }             // GI_GH_SYS_ID
    public long? GiSiSysId { get; set; }            // GI_SI_SYS_ID (source shipment line)
    public long? GiPiSysId { get; set; }            // GI_PI_SYS_ID (source PO/PI line)

    public string GiItemCode { get; set; } = "";    // GI_ITEM_CODE
    public string GiUomCode { get; set; } = "";     // GI_UOM_CODE

    // Ship qty (what the supplier billed us for).
    public decimal GiShipQty { get; set; }          // GI_SHIP_QTY
    public decimal GiShipQtyLs { get; set; }        // GI_SHIP_QTY_LS
    public decimal GiShipQtyBu { get; set; }        // GI_SHIP_QTY_BU

    // Received qty (what actually landed at the location).
    public decimal GiQty { get; set; }              // GI_QTY
    public decimal GiQtyLs { get; set; }            // GI_QTY_LS
    public decimal GiQtyBu { get; set; }            // GI_QTY_BU
    public decimal GiSriQtyBu { get; set; }         // GI_SRI_QTY_BU (returned so far)

    public decimal GiRate { get; set; }             // GI_RATE
    public decimal? GiDiscPerc { get; set; }        // GI_DISC_PERC
    public decimal? GiFcDiscVal { get; set; }       // GI_FC_DISC_VAL
    public decimal GiFcVal { get; set; }            // GI_FC_VAL
    public decimal? GiFcValAfterHDisc { get; set; } // GI_FC_VAL_AFTER_H_DISC
    public decimal? GiLcValAfterHDisc { get; set; } // GI_LC_VAL_AFTER_H_DISC
    public decimal? GiLandCost { get; set; }        // GI_LAND_COST

    public string? GiMainAcntCode { get; set; }     // GI_MAIN_ACNT_CODE
    public string? GiSubAcntCode { get; set; }      // GI_SUB_ACNT_CODE
    public string? GiDivnCode { get; set; }         // GI_DIVN_CODE
    public string? GiDeptCode { get; set; }         // GI_DEPT_CODE
    public string GiFocFlagYn { get; set; } = "N";  // GI_FOC_FLAG_YN
    public string GiExpAllocYn { get; set; } = "Y"; // GI_EXP_ALLOC_YN (default 'Y')

    public DateTime GiCrDt { get; set; }            // GI_CR_DT
    public string GiCrUid { get; set; } = "";       // GI_CR_UID
    public DateTime? GiUpdDt { get; set; }          // GI_UPD_DT
    public string? GiUpdUid { get; set; }           // GI_UPD_UID

    public long? GiWiSysId { get; set; }            // GI_WI_SYS_ID
    public decimal? GiWiQty { get; set; }           // GI_WI_QTY
    public decimal? GiWiQtyLs { get; set; }         // GI_WI_QTY_LS
    public decimal? GiWiQtyBu { get; set; }         // GI_WI_QTY_BU
    public decimal? GiSlQtyBu { get; set; }         // GI_SL_QTY_BU

    public string? GiItemDesc1 { get; set; }        // GI_ITEM_DESC_1
    public string? GiItemDesc2 { get; set; }        // GI_ITEM_DESC_2
    public string? GiItemDesc3 { get; set; }        // GI_ITEM_DESC_3
    public string? GiBarCode { get; set; }          // GI_BAR_CODE

    // Header denormalisation (matches the other OT_* tables).
    public string? GiLocnCode { get; set; }         // GI_LOCN_CODE
    public DateTime? GiDt { get; set; }             // GI_DT
    public string? GiCompCode { get; set; }         // GI_COMP_CODE
}
