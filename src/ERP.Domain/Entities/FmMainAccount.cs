namespace ERP.Domain.Entities;

/// <summary>Main (control) account master — FM_MAIN_ACCOUNT.</summary>
public class FmMainAccount
{
    public string MainAcntCode { get; set; } = string.Empty;   // MAIN_ACNT_CODE — key
    public string MainAcntName { get; set; } = string.Empty;   // MAIN_ACNT_NAME — NOT NULL
    public string? MainAcntShortName { get; set; }             // MAIN_ACNT_SHORT_NAME — NOT NULL
    public string? MainAcntCatg { get; set; }                  // MAIN_ACNT_CATG — NOT NULL, 2 chars
    public string? MainCtlAcntFlag { get; set; }               // MAIN_CTL_ACNT_FLAG — NOT NULL, default 'M'
    public string? MainAcntType { get; set; }                  // MAIN_ACNT_TYPE — NOT NULL, default 'E'
    public string? MainOpenEntryFlag { get; set; }             // MAIN_OPEN_ENTRY_FLAG — NOT NULL, default 'Y'
    public string? MainDesc { get; set; }                      // MAIN_DESC
    public string? MainFrzFlag { get; set; }                   // MAIN_FRZ_FLAG — NOT NULL
    public string? MainInterCompYn { get; set; }               // MAIN_INTER_COMP_YN — default 'N'
    public string? MainBsLvlCode { get; set; }                 // MAIN_BS_LVL_CODE
    public string? MainIeLvlCode { get; set; }                 // MAIN_IE_LVL_CODE
    public string? MainTrnNo { get; set; }                     // MAIN_TRN_NO

    // ── Audit (MAIN_CR_UID / MAIN_CR_DT are NOT NULL) ──
    public string? MainCrUid { get; set; }
    public DateTime? MainCrDt { get; set; }
    public string? MainUpdUid { get; set; }
    public DateTime? MainUpdDt { get; set; }
}
