namespace ERP.Domain.Entities;

/// <summary>OM_ITEM — item master (read-only lookup subset for item search).</summary>
public class OmItem
{
    public string ItemCode { get; set; } = string.Empty; // ITEM_CODE
    public string? ItemName { get; set; }                // ITEM_NAME
    public string? ItemUomCode { get; set; }             // ITEM_UOM_CODE
    public string? ItemCategory { get; set; }            // ITEM_CATEGORY — '1' hidden, '2' service
    public string? ItemFrzFlag { get; set; }             // ITEM_FRZ_FLAG
}
