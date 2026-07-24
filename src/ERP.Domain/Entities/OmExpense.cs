namespace ERP.Domain.Entities;

/// <summary>Expense master (OM_EXPENSE) — expense heads and their GL accounts.</summary>
public class OmExpense
{
    public string ExpCode { get; set; } = string.Empty;   // EXP_CODE — key
    public string ExpName { get; set; } = string.Empty;   // EXP_NAME — NOT NULL
    public string? ExpShortName { get; set; }             // EXP_SHORT_NAME — NOT NULL
    public string? ExpMainAcntCode { get; set; }          // EXP_MAIN_ACNT_CODE
    public string? ExpSubAcntCode { get; set; }           // EXP_SUB_ACNT_CODE
    public string? ExpAllocBy { get; set; }               // EXP_ALLOC_BY — NOT NULL, 1 char
    public string? ExpFrzFlag { get; set; }               // EXP_FRZ_FLAG — NOT NULL, 'Y'/'N'

    // ── Audit (EXP_CR_DT / EXP_CR_UID are NOT NULL; note MOD, not UPD) ──
    public DateTime? ExpCrDt { get; set; }
    public string? ExpCrUid { get; set; }
    public DateTime? ExpModDt { get; set; }
    public string? ExpModUid { get; set; }
}
