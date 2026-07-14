namespace ERP.Domain.Entities;

/// <summary>
/// A user's favourite (pinned) menus — ADM_USER_FAV_MENU.
/// Web-ERP only; separate from the legacy ADM_USER_MENU.
/// Un-pinning sets DeleteYn = 'Y'; rows are never deleted.
/// </summary>
public class AdmUserFavMenu
{
    public string UserId { get; set; } = string.Empty;   // UF_USER_ID
    public string MenuId { get; set; } = string.Empty;   // UF_MENU_ID
    public int? SeqNo { get; set; }                      // UF_SEQ_NO
    public string? DeleteYn { get; set; }                // UF_DELETE_YN

    public string? CrUid { get; set; }
    public DateTime? CrDt { get; set; }
    public string? UpdUid { get; set; }
    public DateTime? UpdDt { get; set; }
}
