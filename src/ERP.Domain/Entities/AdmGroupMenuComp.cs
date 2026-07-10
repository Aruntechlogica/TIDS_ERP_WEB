namespace ERP.Domain.Entities;

/// <summary>
/// Company-specific menu grant for a group (ADM_GROUP_MENU_COMP).
/// This is what frmMain.vb LoadCacheMenus reads to decide the menus a user sees
/// for their group within a given company.
/// </summary>
public class AdmGroupMenuComp
{
    public string GroupId { get; set; } = string.Empty;  // GMC_GROUP_ID
    public string MenuId { get; set; } = string.Empty;   // GMC_MENU_ID
    public string CompCode { get; set; } = string.Empty; // GMC_COMP_CODE
    public string CrUid { get; set; } = string.Empty;    // GMC_CR_UID  (NOT NULL)
    public System.DateTime CrDt { get; set; }            // GMC_CR_DT   (NOT NULL)
    public string? UpdUid { get; set; }
    public System.DateTime? UpdDt { get; set; }
}
