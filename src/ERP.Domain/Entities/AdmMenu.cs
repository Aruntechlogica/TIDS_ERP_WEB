namespace ERP.Domain.Entities;

public class AdmMenu
{
    public string MenuId { get; set; } = string.Empty;
    public string MenuScrName { get; set; } = string.Empty;
    public string? MenuParentId { get; set; }
    public string? MenuAction { get; set; }
    public int? MenuLevel { get; set; }
    public string? MenuActionType { get; set; }
    public int? MenuDispSeqNo { get; set; }
    public string? MenuBigYn { get; set; }
    public string? MenuImage { get; set; }
    public string? MenuOthersYn { get; set; }
    public string MenuWebAcess { get; set; }

    // ── Menu Entry (General tab) fields ──
    public string? MenuHelpText1 { get; set; }
    public string? MenuHelpText2 { get; set; }
    public string? MenuRemarks { get; set; }
    public string? MenuWebAction { get; set; }
    public string? MenuFrzFlag { get; set; }

    // ── Transaction linkage (Form menus only; see db/ADM_MENU_TXN_COLUMNS.sql) ──
    /// <summary>'F' = Finance, 'O' = Operation. Null for non-Form menus.</summary>
    public string? MenuTxnModule { get; set; }
    public string? MenuTxnType { get; set; }
    public string? MenuTxnCode { get; set; }

    // ── Audit ──
    public string? MenuCrUid { get; set; }
    public DateTime? MenuCrDt { get; set; }
    public string? MenuUpdUid { get; set; }
    public DateTime? MenuUpdDt { get; set; }
}
