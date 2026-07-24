namespace ERP.Domain.Entities;

/// <summary>Reason master (OM_REASON) — reason codes used across transactions.</summary>
public class OmReason
{
    public string ResCode { get; set; } = string.Empty;   // RES_CODE — key
    public string ResName { get; set; } = string.Empty;   // RES_NAME — NOT NULL
    public string? ResShortName { get; set; }             // RES_SHORT_NAME — NOT NULL
    public string? ResFrzFlag { get; set; }               // RES_FRZ_FLAG — NOT NULL, 'Y'/'N'

    // ── Audit (RES_CR_DT / RES_CR_UID are NOT NULL) ──
    public DateTime? ResCrDt { get; set; }
    public string? ResCrUid { get; set; }
    public string? ResUpdUid { get; set; }
    public DateTime? ResUpdDt { get; set; }

    // RES_SYS_ID (identity) and RES_REV_NO are intentionally not mapped.
}
