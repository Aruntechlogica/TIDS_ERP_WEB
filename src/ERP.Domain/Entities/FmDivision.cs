namespace ERP.Domain.Entities;

/// <summary>Division master (FM_DIVISION), keyed by company + division code.</summary>
public class FmDivision
{
    public string CompCode { get; set; } = string.Empty; // DIVN_COMP_CODE
    public string DivnCode { get; set; } = string.Empty;  // DIVN_CODE
    public string DivnName { get; set; } = string.Empty;  // DIVN_NAME — NOT NULL
    public string? DivnShortName { get; set; }            // DIVN_SHORT_NAME — NOT NULL
    public string? DivnHeader { get; set; }               // DIVN_HEADER — NOT NULL
    public string? DivnIncharge { get; set; }             // DIVN_INCHARGE
    public string? FrzFlag { get; set; }                  // DIVN_FRZ_FLAG — NOT NULL, 'Y'/'N'

    // ── Audit (DIVN_CR_UID / DIVN_CR_DT are NOT NULL) ──
    public string? DivnCrUid { get; set; }
    public DateTime? DivnCrDt { get; set; }
    public string? DivnUpdUid { get; set; }
    public DateTime? DivnUpdDt { get; set; }
}
