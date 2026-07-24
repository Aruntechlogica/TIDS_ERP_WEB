namespace ERP.Domain.Entities;

public class OmCountry
{
    public string CouCode { get; set; } = string.Empty;   // COU_CODE — key
    public string CouName { get; set; } = string.Empty;   // COU_NAME — NOT NULL
    public string? CouShortName { get; set; }             // COU_SHORT_NAME
    public string? CouFrzFlag { get; set; }               // COU_FRZ_FLAG — 'Y' = frozen/inactive

    // ── Audit ──
    public DateTime? CouCrDt { get; set; }
    public string? CouCrUid { get; set; }
    public string? CouUpdUid { get; set; }
    public DateTime? CouUpdDt { get; set; }
}
