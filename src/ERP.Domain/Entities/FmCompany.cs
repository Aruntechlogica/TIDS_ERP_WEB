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
    public string? CompAdd2 { get; set; }           // COMP_ADD_2
    public string? CompAdd3 { get; set; }           // COMP_ADD_3
    public string? CompVatNo { get; set; }          // COMP_VAT_NO
    public string? CompBackgndColor { get; set; }   // COMP_BACKGND_COLOR — per-company accent
    public string? CompHeader { get; set; }         // COMP_HEADER — NOT NULL; mirrors the short name
    public string? CompFrzFlag { get; set; }        // COMP_FRZ_FLAG — 'Y' = frozen/inactive

    // ── Audit — stamped from the logged-in user (COMP_CR_UID is NOT NULL) ──
    public string? CompCrUid { get; set; }
    public DateTime? CompCrDt { get; set; }
    public string? CompUpdUid { get; set; }
    public DateTime? CompUpdDt { get; set; }
}
