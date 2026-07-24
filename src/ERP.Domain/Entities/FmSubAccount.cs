namespace ERP.Domain.Entities;

/// <summary>Sub account master — FM_SUB_ACCOUNT.</summary>
public class FmSubAccount
{
    public string SubAcntCode { get; set; } = string.Empty;    // SUB_ACNT_CODE — key
    public string SubAcntName { get; set; } = string.Empty;    // SUB_ACNT_NAME — NOT NULL
    public string? SubAcntShortName { get; set; }              // SUB_ACNT_SHORT_NAME — NOT NULL
    public string? SubDesc { get; set; }                       // SUB_DESC
    public string? SubFrzFlag { get; set; }                    // SUB_FRZ_FLAG — NOT NULL, default 'N'
    public string? SubInterCompYn { get; set; }                // SUB_INTER_COMP_YN — default 'N'
    public string? SubVatNo { get; set; }                      // SUB_VAT_NO

    // ── Audit (SUB_CR_UID / SUB_CR_DT are NOT NULL) ──
    public string? SubCrUid { get; set; }
    public DateTime? SubCrDt { get; set; }
    public string? SubUpdUid { get; set; }
    public DateTime? SubUpdDt { get; set; }
}
