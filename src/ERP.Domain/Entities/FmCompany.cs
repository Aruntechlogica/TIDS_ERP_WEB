namespace ERP.Domain.Entities;

public class FmCompany
{
    public string CompCode { get; set; } = string.Empty;
    public string CompName { get; set; } = string.Empty;
    public string? ClientId { get; set; }

    // ── Company switcher / branding ──
    public string? CompShortName { get; set; }      // COMP_SHORT_NAME
    public string? CompNameInAr { get; set; }       // COMP_NAME_IN_AR
    public string? CompAdd1 { get; set; }           // COMP_ADD_1
    public string? CompVatNo { get; set; }          // COMP_VAT_NO
    public string? CompBackgndColor { get; set; }   // COMP_BACKGND_COLOR — per-company accent
    public string? CompFrzFlag { get; set; }        // COMP_FRZ_FLAG — 'Y' = frozen/inactive
}
