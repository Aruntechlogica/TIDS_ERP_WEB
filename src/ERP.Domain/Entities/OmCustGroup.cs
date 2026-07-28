namespace ERP.Domain.Entities;

/// <summary>Customer group master — OM_CUST_GROUP. CG_TYPE references a group type.</summary>
public class OmCustGroup
{
    public string CgCode { get; set; } = string.Empty;   // CG_CODE — key
    public string? CgType { get; set; }                  // CG_TYPE — NOT NULL, → OM_CUST_GROUP_TYPE
    public string CgName { get; set; } = string.Empty;   // CG_NAME — NOT NULL
    public string? CgShortName { get; set; }             // CG_SHORT_NAME — NOT NULL
    public string? CgFrzFlg { get; set; }                // CG_FRZ_FLG — NOT NULL, default 'N'
    public string? CgGroupMatchAllow { get; set; }       // CG_GROUP_MATCH_ALLOW — default 'N'
    public string? CgGroupFocYn { get; set; }            // CG_GROUP_FOC_YN — default 'Y'

    // ── Audit (CG_CR_UID / CG_CR_DT are NOT NULL) ──
    public string? CgCrUid { get; set; }
    public DateTime? CgCrDt { get; set; }
    public string? CgUpdUid { get; set; }
    public DateTime? CgUpdDt { get; set; }
}
