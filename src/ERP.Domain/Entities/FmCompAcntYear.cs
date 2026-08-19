namespace ERP.Domain.Entities;

/// <summary>FM_COMP_ACNT_YEAR — accounting years per company (read-only lookup).</summary>
public class FmCompAcntYear
{
    public string? CayCompCode { get; set; }        // CAY_COMP_CODE
    public int CayAcntYear { get; set; }            // CAY_ACNT_YEAR
    public string CayPrevCurrNext { get; set; } = string.Empty; // CAY_PREV_CURR_NEXT — 'P'/'C'/'N'
}
