namespace ERP.Domain.Entities;

/// <summary>Sales return line — OT_CUST_SALE_RET_ITEM. Child of OT_CUST_SALE_RET_HEAD.</summary>
public class OtCustSaleRetItem
{
    public long CsriSysId { get; set; }                    // CSRI_SYS_ID — key (SEQ_OT_CUST_SALE_RET_ITEM)
    public long CsriCsrhSysId { get; set; }                // CSRI_CSRH_SYS_ID — FK to header, NOT NULL
    public long? CsriCsrrSysId { get; set; }               // CSRI_CSRR_SYS_ID — link to Sales Return Request (if wired)
    public long? CsriDniSysId { get; set; }                // CSRI_DNI_SYS_ID — link to Delivery Note item
    public long? CsriInviSysId { get; set; }               // CSRI_INVI_SYS_ID — link back to source OT_INVOICE_ITEM
    public string CsriItemCode { get; set; } = "";        // CSRI_ITEM_CODE — NOT NULL
    public string CsriUomCode { get; set; } = "";         // CSRI_UOM_CODE — NOT NULL
    public decimal CsriQty { get; set; }                   // CSRI_QTY — NOT NULL
    public decimal CsriQtyLs { get; set; }                 // CSRI_QTY_LS — NOT NULL
    public decimal CsriQtyBu { get; set; }                 // CSRI_QTY_BU — base-unit qty (= qty until UOM wired)
    public string CsriResCode { get; set; } = "";         // CSRI_RES_CODE — NOT NULL (return reason, OM_REASON)
    public decimal CsriRate { get; set; }                  // CSRI_RATE — NOT NULL
    public decimal CsriDiscPerc { get; set; }              // CSRI_DISC_PERC — NOT NULL
    public decimal CsriFcDiscVal { get; set; }             // CSRI_FC_DISC_VAL — NOT NULL
    public decimal CsriFcVal { get; set; }                 // CSRI_FC_VAL — line value, NOT NULL
    public string CsriItemDesc1 { get; set; } = "";       // CSRI_ITEM_DESC_1 — NOT NULL
    public string? CsriItemDesc2 { get; set; }            // CSRI_ITEM_DESC_2
    public string? CsriItemDesc3 { get; set; }            // CSRI_ITEM_DESC_3

    // Denormalized-from-header columns (mirror what the Invoice item stamps itself
    // for trigger-less DBs — safest to always populate).
    public string? CsriLocnCode { get; set; }             // CSRI_LOCN_CODE — from header
    public DateTime? CsriDt { get; set; }                  // CSRI_DT — from header
    public string? CsriCompCode { get; set; }             // CSRI_COMP_CODE — from header
    public string? CsriBarCode { get; set; }              // CSRI_BAR_CODE

    // ── Audit ──
    public DateTime CsriCrDt { get; set; }
    public string CsriCrUid { get; set; } = "";
    public DateTime? CsriUpdDt { get; set; }
    public string? CsriUpdUid { get; set; }
}
