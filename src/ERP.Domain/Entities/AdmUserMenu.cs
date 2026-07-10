namespace ERP.Domain.Entities;

public class AdmUserMenu
{
    public string UserId { get; set; } = string.Empty;
    public string MenuId { get; set; } = string.Empty;
    public int? SeqNo { get; set; }
    public string UgGrId { get; set; } = string.Empty;   // UM_UG_GR_ID  (NOT NULL)
    public string MenuDesc { get; set; } = string.Empty; // UM_MENU_DESC (NOT NULL)
    public string? DeleteYn { get; set; }
    public string? FrzFlag { get; set; }
}
