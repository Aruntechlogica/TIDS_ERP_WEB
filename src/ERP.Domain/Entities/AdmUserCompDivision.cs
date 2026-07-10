namespace ERP.Domain.Entities;

/// <summary>Divisions assigned to a user within a company (ADM_USER_COMP_DIVISION).</summary>
public class AdmUserCompDivision
{
    public string UserId { get; set; } = string.Empty;   // UCDN_USER_ID
    public string CompCode { get; set; } = string.Empty;  // UCDN_COMP_CODE
    public string DivnCode { get; set; } = string.Empty;  // UCDN_DIVN_CODE
    public string FrzFlag { get; set; } = "N";            // UCDN_FRZ_FLAG (NOT NULL)
    public System.DateTime CrDt { get; set; }             // UCDN_CR_DT   (NOT NULL)
    public string CrUid { get; set; } = string.Empty;     // UCDN_CR_UID  (NOT NULL)
    public string? UpdUid { get; set; }
    public System.DateTime? UpdDt { get; set; }
}
