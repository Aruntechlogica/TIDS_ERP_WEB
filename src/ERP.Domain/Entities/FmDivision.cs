namespace ERP.Domain.Entities;

/// <summary>Division master (FM_DIVISION), keyed by company + division code.</summary>
public class FmDivision
{
    public string CompCode { get; set; } = string.Empty; // DIVN_COMP_CODE
    public string DivnCode { get; set; } = string.Empty;  // DIVN_CODE
    public string DivnName { get; set; } = string.Empty;  // DIVN_NAME
    public string? FrzFlag { get; set; }                  // DIVN_FRZ_FLAG
}
