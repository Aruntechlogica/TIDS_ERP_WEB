namespace ERP.Domain.Entities;

/// <summary>Item sub-group child — OM_ITEM_SUB_GROUP (keyed by group + sub-group code).</summary>
public class OmItemSubGroup
{
    public string IsgIgCode { get; set; } = string.Empty;    // ISG_IG_CODE — key part → OM_ITEM_GROUP
    public string IsgCode { get; set; } = string.Empty;      // ISG_CODE — key part
    public string IsgName { get; set; } = string.Empty;      // ISG_NAME — NOT NULL
    public string IsgShortName { get; set; } = string.Empty; // ISG_SHORT_NAME — NOT NULL
    public string? IsgFrzFlag { get; set; }                  // ISG_FRZ_FLAG — NOT NULL, default 'N'

    // ── Audit (ISG_CR_UID / ISG_CR_DT are NOT NULL) ──
    public string? IsgCrUid { get; set; }
    public DateTime? IsgCrDt { get; set; }
    public string? IsgUpdUid { get; set; }
    public DateTime? IsgUpdDt { get; set; }
}
