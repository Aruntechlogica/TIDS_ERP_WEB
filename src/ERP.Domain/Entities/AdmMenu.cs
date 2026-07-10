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
}
