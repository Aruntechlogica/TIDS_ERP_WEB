namespace ERP.Domain.Entities;

/// <summary>Maps a user to the companies they belong to (ADM_USER_COMP).</summary>
public class AdmUserComp
{
    public string UserId { get; set; } = string.Empty;   // UC_USER_ID
    public string CompCode { get; set; } = string.Empty;  // UC_COMP_CODE
    public string? CrUid { get; set; }
    public System.DateTime? CrDt { get; set; }
}
