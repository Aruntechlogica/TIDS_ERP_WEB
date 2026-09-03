namespace ERP.Domain.Entities;

/// <summary>Price list header — OM_PRICE_LIST. Composite key
/// (PL_COMP_CODE, PL_CODE) — a price-list code is unique within a company.</summary>
public class OmPriceList
{
    public string PlCompCode { get; set; } = string.Empty;      // PL_COMP_CODE
    public string PlCode { get; set; } = string.Empty;          // PL_CODE
    public short PlCustPlNum { get; set; }                      // PL_CUST_PL_NUM
    public string? PlName { get; set; }                         // PL_NAME
    public string? PlShortName { get; set; }                    // PL_SHORT_NAME
    public string PlCurrCode { get; set; } = string.Empty;      // PL_CURR_CODE
    public decimal PlProfitPerc { get; set; }                   // PL_PROFIT_PERC
    public decimal PlMinProfitPerc { get; set; }                // PL_MIN_PROFIT_PERC
    public string? PlCopyPlCode { get; set; }
    public string? PlCopyCalcFlag { get; set; }
    public string? PlCopyCurrCode { get; set; }
    public string PlFrzFlag { get; set; } = "N";                // PL_FRZ_FLAG
    public System.DateTime PlCrDt { get; set; }
    public string PlCrUid { get; set; } = string.Empty;
    public string? PlUpdUid { get; set; }
    public System.DateTime? PlUpdDt { get; set; }
}
