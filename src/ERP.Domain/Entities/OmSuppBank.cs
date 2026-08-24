namespace ERP.Domain.Entities;

/// <summary>Supplier bank account child — OM_SUPP_BANK (keyed by supplier + bank id).</summary>
public class OmSuppBank
{
    public string SbSuppCode { get; set; } = string.Empty; // SB_SUPP_CODE — key part
    public string SbBnkId { get; set; } = string.Empty;    // SB_BNK_ID — key part, NOT NULL
    public string SbBranch { get; set; } = string.Empty;   // SB_BRANCH — NOT NULL
    public string? SbAcntNo { get; set; }                  // SB_ACNT_NO
    public string? SbFrzFlag { get; set; }                 // SB_FRZ_FLAG — NOT NULL, default 'N'

    // ── Audit (SB_CR_UID / SB_CR_DT are NOT NULL) ──
    public string? SbCrUid { get; set; }
    public DateTime? SbCrDt { get; set; }
    public string? SbUpdUid { get; set; }
    public DateTime? SbUpdDt { get; set; }
}
