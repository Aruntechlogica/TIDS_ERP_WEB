namespace ERP.Domain.Entities;

/// <summary>Item sub-type child — OM_ITEM_SUB_TYPE (keyed by type + sub-type code).</summary>
public class OmItemSubType
{
    public string IstItCode { get; set; } = string.Empty;    // IST_IT_CODE — key part → OM_ITEM_TYPE
    public string IstCode { get; set; } = string.Empty;      // IST_CODE — key part
    public string IstName { get; set; } = string.Empty;      // IST_NAME — NOT NULL
    public string IstShortName { get; set; } = string.Empty; // IST_SHORT_NAME — NOT NULL
    public string? IstFrzFlag { get; set; }                  // IST_FRZ_FLAG — NOT NULL, default 'N'

    // ── Audit (create = IST_CR_*, update = IST_MOD_*) ──
    public string? IstCrUid { get; set; }
    public DateTime? IstCrDt { get; set; }
    public string? IstModUid { get; set; }
    public DateTime? IstModDt { get; set; }
}
