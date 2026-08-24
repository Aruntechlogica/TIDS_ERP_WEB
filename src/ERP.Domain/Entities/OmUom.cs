namespace ERP.Domain.Entities;

/// <summary>Unit-of-measure master — OM_UOM (audit uses UOM_MOD_* for updates).</summary>
public class OmUom
{
    public string UomCode { get; set; } = string.Empty;      // UOM_CODE — key
    public string UomName { get; set; } = string.Empty;      // UOM_NAME — NOT NULL
    public string UomShortName { get; set; } = string.Empty; // UOM_SHORT_NAME — NOT NULL
    public string? UomFrzFlag { get; set; }                  // UOM_FRZ_FLAG — NOT NULL, default 'N'

    // ── Audit (create = UOM_CR_*, update = UOM_MOD_*) ──
    public string? UomCrUid { get; set; }
    public DateTime? UomCrDt { get; set; }
    public string? UomModUid { get; set; }
    public DateTime? UomModDt { get; set; }
}
