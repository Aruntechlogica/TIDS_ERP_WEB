namespace ERP.Domain.Entities;

/// <summary>Customer group type master — OM_CUST_GROUP_TYPE.</summary>
public class OmCustGroupType
{
    public string CgtCode { get; set; } = string.Empty;   // CGT_CODE — key
    public string CgtName { get; set; } = string.Empty;   // CGT_NAME — NOT NULL
    public string? CgtShortName { get; set; }             // CGT_SHORT_NAME
    public string? CgtFrzFlag { get; set; }               // CGT_FRZ_FLAG — NOT NULL, default 'N'

    // ── Audit (CGT_CR_UID / CGT_CR_DT are NOT NULL) ──
    public string? CgtCrUid { get; set; }
    public DateTime? CgtCrDt { get; set; }
    public string? CgtUpdUid { get; set; }
    public DateTime? CgtUpdDt { get; set; }
}
