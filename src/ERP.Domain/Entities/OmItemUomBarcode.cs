namespace ERP.Domain.Entities;

/// <summary>OM_ITEM_UOM_BARCODE — barcodes per item/UOM. IUB_SYS_ID is a generated
/// surrogate key (assigned MAX+1 on insert).</summary>
public class OmItemUomBarcode
{
    public long IubSysId { get; set; }                      // IUB_SYS_ID — key (generated)
    public string IubItemCode { get; set; } = string.Empty; // IUB_ITEM_CODE — NOT NULL
    public string IubUomCode { get; set; } = string.Empty;  // IUB_UOM_CODE — NOT NULL
    public string? IubBarCode { get; set; }                 // IUB_BAR_CODE
    public int? IubRowVer { get; set; }                     // IUB_ROW_VER

    // ── Audit (IUB_CR_UID / IUB_CR_DT are NOT NULL) ──
    public string? IubCrUid { get; set; }
    public DateTime? IubCrDt { get; set; }
    public string? IubUpdUid { get; set; }
    public DateTime? IubUpdDt { get; set; }
}
