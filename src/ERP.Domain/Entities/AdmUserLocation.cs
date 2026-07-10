namespace ERP.Domain.Entities;

/// <summary>Locations assigned to a user (ADM_USER_LOCATION).</summary>
public class AdmUserLocation
{
    public string LocnCode { get; set; } = string.Empty; // UL_LOCN_CODE
    public string UserId { get; set; } = string.Empty;    // UL_USER_ID
    public string FrzFlag { get; set; } = "N";            // UL_FRZ_FLAG (NOT NULL)
    public System.DateTime? CrDt { get; set; }
    public string? CrUid { get; set; }
    public string? UpdUid { get; set; }
    public System.DateTime? UpdDt { get; set; }
    public int? SysId { get; set; }
}
