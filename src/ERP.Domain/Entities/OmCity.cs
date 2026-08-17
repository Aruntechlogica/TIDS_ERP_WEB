namespace ERP.Domain.Entities;

public class OmCity
{
    public string CitCode { get; set; } = string.Empty;       // CIT_CODE — key
    public string CitCouCode { get; set; } = string.Empty;    // CIT_COU_CODE — country, NOT NULL
    public string? CitName { get; set; }                      // CIT_NAME
    public string? CitShortName { get; set; }                 // CIT_SHORT_NAME
    public string? CitFrzFlag { get; set; }                   // CIT_FRZ_FLAG — 'Y' = frozen/inactive

    // ── Audit ──
    public DateTime? CitCrDt { get; set; }
    public string? CitCrUid { get; set; }
    public string? CitUpdUid { get; set; }
    public DateTime? CitUpdDt { get; set; }
}
