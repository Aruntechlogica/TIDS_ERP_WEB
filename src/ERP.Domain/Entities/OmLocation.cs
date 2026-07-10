namespace ERP.Domain.Entities;

/// <summary>Location master (OM_LOCATION).</summary>
public class OmLocation
{
    public string LocnCode { get; set; } = string.Empty; // LOCN_CODE
    public string LocnName { get; set; } = string.Empty;  // LOCN_NAME
    public string? CompCode { get; set; }                 // LOCN_COMP_CODE
    public string? FrzFlag { get; set; }                  // LOCN_FRZ_FLAG
}
