namespace ERP.Domain.Entities;

/// <summary>
/// The valid main/sub account pairings — FM_MAIN_SUB, keyed by
/// (MS_MAIN_ACNT_CODE, MS_SUB_ACNT_CODE). Postings reference a PAIR, so a main and
/// a sub that are each valid on their own are not necessarily a legal combination.
/// </summary>
public class FmMainSub
{
    public string MsMainAcntCode { get; set; } = string.Empty;   // MS_MAIN_ACNT_CODE
    public string MsSubAcntCode { get; set; } = string.Empty;    // MS_SUB_ACNT_CODE
    public string? MsMainAcntName { get; set; }                  // MS_MAIN_ACNT_NAME
    public string? MsSubAcntName { get; set; }                   // MS_SUB_ACNT_NAME
    public string? MsSubAcntShortName { get; set; }              // MS_SUB_ACNT_SHORT_NAME

    // ── Audit (MS_CR_UID / MS_CR_DT are NOT NULL) ──
    public string? MsCrUid { get; set; }
    public DateTime? MsCrDt { get; set; }
    public string? MsUpdUid { get; set; }
    public DateTime? MsUpdDt { get; set; }
}
