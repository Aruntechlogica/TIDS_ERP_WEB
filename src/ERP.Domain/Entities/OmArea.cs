namespace ERP.Domain.Entities;

public class OmArea
{
    public string AreCode { get; set; } = string.Empty;       // ARE_CODE — key
    public string AreCitCode { get; set; } = string.Empty;    // ARE_CIT_CODE — city, NOT NULL
    public string AreCouCode { get; set; } = string.Empty;    // ARE_COU_CODE — country, NOT NULL
    public string? AreName { get; set; }                      // ARE_NAME
    public string? AreShortName { get; set; }                 // ARE_SHORT_NAME
    public string? AreFrzFlag { get; set; }                   // ARE_FRZ_FLAG — 'Y' = frozen/inactive

    // ── Audit ──
    public DateTime? AreCrDt { get; set; }
    public string? AreCrUid { get; set; }
    public string? AreUpdUid { get; set; }
    public DateTime? AreUpdDt { get; set; }
}
