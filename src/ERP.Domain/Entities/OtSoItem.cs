namespace ERP.Domain.Entities;

/// <summary>Sales order line — OT_SO_ITEM. Child of OT_SO_HEAD.</summary>
public class OtSoItem
{
    public long SoiSysId { get; set; }                     // SOI_SYS_ID — key (generated)
    public long SoiSohSysId { get; set; }                  // SOI_SOH_SYS_ID — FK to header
    public string SoiItemCode { get; set; } = "";          // SOI_ITEM_CODE
    public string SoiUomCode { get; set; } = "";           // SOI_UOM_CODE
    public decimal SoiQty { get; set; }                    // SOI_QTY
    public decimal SoiQtyLs { get; set; }                  // SOI_QTY_LS — loose qty
    public decimal SoiQtyBu { get; set; }                  // SOI_QTY_BU — base-unit qty (=qty until UOM wired)
    public decimal SoiRate { get; set; }                   // SOI_RATE
    public decimal SoiDiscPerc { get; set; }               // SOI_DISC_PERC
    public decimal SoiFcDiscVal { get; set; }              // SOI_FC_DISC_VAL
    public decimal SoiFcVal { get; set; }                  // SOI_FC_VAL — line value
    // Reservation / delivery / invoice running quantities — all NOT NULL, default 0.
    public decimal SoiResvQty { get; set; }
    public decimal SoiResvQtyLs { get; set; }
    public decimal SoiResvQtyBu { get; set; }
    public decimal SoiResvUtilQtyBu { get; set; }
    public decimal SoiDniQtyBu { get; set; }
    public decimal SoiInviQtyBu { get; set; }
    public decimal SoiInviDnQtyBu { get; set; }
    public decimal SoiDniInvQtyBu { get; set; }
    public string SoiItemDesc1 { get; set; } = "0";        // SOI_ITEM_DESC_1 — NOT NULL
    public string? SoiItemDesc2 { get; set; }
    public string SoiFocFlag { get; set; } = "N";          // SOI_FOC_FLAG — NOT NULL
    public decimal? SoiSlNo { get; set; }                  // SOI_SL_NO
    public string? SoiRemarks { get; set; }

    // ── Audit ──
    public DateTime SoiCrDt { get; set; }
    public string SoiCrUid { get; set; } = "";
    public DateTime? SoiUpdDt { get; set; }
    public string? SoiUpdUid { get; set; }
}
