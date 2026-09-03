namespace ERP.Domain.Entities;

/// <summary>Sales invoice line — OT_INVOICE_ITEM. Child of OT_INVOICE_HEAD.</summary>
public class OtInvoiceItem
{
    public long InviSysId { get; set; }                    // INVI_SYS_ID — key (generated)
    public long InviInvhSysId { get; set; }                // INVI_INVH_SYS_ID — FK to header, NOT NULL
    public string InviItemCode { get; set; } = "";         // INVI_ITEM_CODE — NOT NULL
    public string InviUomCode { get; set; } = "";          // INVI_UOM_CODE — NOT NULL
    public decimal InviQty { get; set; }                   // INVI_QTY — NOT NULL
    public decimal InviQtyLs { get; set; }                 // INVI_QTY_LS — NOT NULL
    public decimal InviQtyBu { get; set; }                 // INVI_QTY_BU — base-unit qty (=qty until UOM wired)
    public decimal InviResvUtilQtyBu { get; set; }         // INVI_RESV_UTIL_QTY_BU — NOT NULL
    public decimal InviRate { get; set; }                  // INVI_RATE — NOT NULL
    public decimal InviDiscPerc { get; set; }              // INVI_DISC_PERC — NOT NULL
    public decimal InviFcDiscVal { get; set; }             // INVI_FC_DISC_VAL — NOT NULL
    public decimal InviFcVal { get; set; }                 // INVI_FC_VAL — line value, NOT NULL
    public string InviFocFlag { get; set; } = "N";         // INVI_FOC_FLAG — NOT NULL
    public decimal InviDniQtyBu { get; set; }              // INVI_DNI_QTY_BU — NOT NULL
    public decimal InviCsriQtyBu { get; set; }             // INVI_CSRI_QTY_BU — NOT NULL
    public string InviUpdStkFlag { get; set; } = "Y";      // INVI_UPD_STK_FLAG — NOT NULL
    public string InviItemDesc1 { get; set; } = "0";       // INVI_ITEM_DESC_1 — NOT NULL
    public string? InviItemDesc2 { get; set; }             // INVI_ITEM_DESC_2
    public decimal InviFocVal { get; set; }                // INVI_FOC_VAL — NOT NULL, default 0
    public decimal InviFocRate { get; set; }               // INVI_FOC_RATE — NOT NULL, default 0
    public string? InviTaxCode { get; set; }               // INVI_TAX_CODE
    public decimal? InviFcTaxVal { get; set; }             // INVI_FC_TAX_VAL — computed line tax
    public decimal? InviLcTaxVal { get; set; }             // INVI_LC_TAX_VAL
    public decimal? InviFcValIncTax { get; set; }          // INVI_FC_VAL_INC_TAX
    public int? InviSlNo { get; set; }                     // INVI_SL_NO
    public string? InviRemarks { get; set; }               // INVI_REMARKS
    // Traceability back to the source OT_SO_ITEM row when this line was pulled
    // from a Sales Order via the Item Pull modal. NULL for direct-entry lines.
    public long? InviSoiSysId { get; set; }                // INVI_SOI_SYS_ID

    // Denormalized from the header, stamped by OT_INV_ITEM_UPD_LOCDT_TRG01 on
    // legacy Oracle. The app now stamps them itself in BuildLinesAsync so
    // trigger-less deployments do not hit NOT NULL on these columns.
    public string InviCompCode { get; set; } = "";         // INVI_COMP_CODE — NOT NULL, from header
    public string InviLocnCode { get; set; } = "";         // INVI_LOCN_CODE — NOT NULL, from header
    public DateTime InviDt { get; set; }                   // INVI_DT — NOT NULL, from header

    // ── Audit ──
    public DateTime InviCrDt { get; set; }
    public string InviCrUid { get; set; } = "";
    public DateTime? InviUpdDt { get; set; }
    public string? InviUpdUid { get; set; }
}
