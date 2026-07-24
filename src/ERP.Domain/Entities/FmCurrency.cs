namespace ERP.Domain.Entities;

public class FmCurrency
{
    public string CurrCode { get; set; } = string.Empty;   // CURR_CODE — key
    public string? CurrName { get; set; }                  // CURR_NAME

    // ── Formatting ──
    public int? CurrDecimal { get; set; }                  // CURR_DECIMAL — decimals for amounts
    public string? CurrUnitName { get; set; }              // CURR_UNIT_NAME — minor unit, e.g. "Fils"
    public string? CurrFmtMask { get; set; }               // CURR_FMT_MASK — Oracle display mask
    public int? CurrTaxDecimal { get; set; }               // CURR_TAX_DECIMAL
    public int? CurrPosDecimal { get; set; }               // CURR_POS_DECIMAL — decimals at POS

    public string? CurrFrzFlag { get; set; }               // CURR_FRZ_FLAG — 'Y' = frozen/inactive

    // ── Audit ──
    public string? CurrCrUid { get; set; }
    public DateTime? CurrCrDt { get; set; }
    public string? CurrUpdUid { get; set; }
    public DateTime? CurrUpdDt { get; set; }
}
