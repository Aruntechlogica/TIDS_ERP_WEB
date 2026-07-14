namespace ERP.Domain.Entities;

public class AdmGroupMenu
{
    public string GroupId { get; set; } = string.Empty;
    public string MenuId { get; set; } = string.Empty;

    // Per-menu operation permissions (CHAR(1) 'Y'/'N' in ADM_GROUP_MENU).
    public string AllowInsert { get; set; } = "N";
    public string AllowUpdate { get; set; } = "N";
    public string AllowDelete { get; set; } = "N";
    public string AllowView   { get; set; } = "N";
    public string AllowPrint  { get; set; } = "N";
    public string AllowMail   { get; set; } = "N";
    public string AllowExport { get; set; } = "N";

    // Audit columns.
    public string? CrUid { get; set; }
    public DateTime? CrDt { get; set; }
    public string? UpdUid { get; set; }
    public DateTime? UpdDt { get; set; }
}
