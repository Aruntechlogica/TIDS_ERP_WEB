namespace ERP.Domain.Entities;

/// <summary>Item ↔ UOM child — OM_ITEM_UOM (keyed by item + uom).</summary>
public class OmItemUom
{
    public string IuItemCode { get; set; } = string.Empty; // IU_ITEM_CODE — key part
    public string IuUomCode { get; set; } = string.Empty;  // IU_UOM_CODE — key part → OM_UOM
    public int IuMaxLoose { get; set; }                    // IU_MAX_LOOSE — NOT NULL
    public int IuUnits { get; set; }                       // IU_UNITS — NOT NULL
    public decimal? IuWeight { get; set; }                 // IU_WEIGHT
    public decimal? IuWidth { get; set; }                  // IU_WIDTH
    public decimal? IuLength { get; set; }                 // IU_LENGTH
    public decimal? IuHeight { get; set; }                 // IU_HEIGHT
    public string? IuFrzFlag { get; set; }                 // IU_FRZ_FLAG — NOT NULL, default 'N'
    public decimal? IuCbm { get; set; }                    // IU_CBM
    public decimal? Iu20gp { get; set; }                   // IU_20GP
    public decimal? Iu40hq { get; set; }                   // IU_40HQ
    public int? IuNoOfUnInPallets { get; set; }            // IU_NO_OF_UN_IN_PALLETS
    public decimal? IuNetWt { get; set; }                  // IU_NET_WT
    public decimal? IuGrossWt { get; set; }                // IU_GROSS_WT

    // ── Audit (IU_CR_UID / IU_CR_DT are NOT NULL) ──
    public string? IuCrUid { get; set; }
    public DateTime? IuCrDt { get; set; }
    public string? IuUpdUid { get; set; }
    public DateTime? IuUpdDt { get; set; }
}
