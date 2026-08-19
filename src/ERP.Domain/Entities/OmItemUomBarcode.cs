namespace ERP.Domain.Entities;

/// <summary>OM_ITEM_UOM_BARCODE — barcodes per item/UOM (read-only lookup for item search).</summary>
public class OmItemUomBarcode
{
    public string IubItemCode { get; set; } = string.Empty; // IUB_ITEM_CODE
    public string? IubBarCode { get; set; }                 // IUB_BAR_CODE
}
