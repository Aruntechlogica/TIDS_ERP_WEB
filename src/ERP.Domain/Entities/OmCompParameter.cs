namespace ERP.Domain.Entities;

/// <summary>OM_COMP_PARAMETER — company parameters (e.g. CPMTH current month) (read-only lookup).</summary>
public class OmCompParameter
{
    public string ParaCompCode { get; set; } = string.Empty; // PARA_COMP_CODE
    public string ParaCode { get; set; } = string.Empty;     // PARA_CODE
    public string ParaValue { get; set; } = string.Empty;    // PARA_VALUE
}
