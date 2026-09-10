namespace ERP.Domain.Entities;

/// <summary>Currency exchange-rate row from FM_EXCHANGE_RATE — one BUY / SELL
/// pair per (CER_CURR_CODE) effective between CER_EFF_FRM_DT and CER_EFF_TO_DT.
/// The DDL declares no PK — mapped HasNoKey since read-only lookups only.</summary>
public class FmExchangeRate
{
    public string? CerCurrCode { get; set; }         // CER_CURR_CODE
    public DateTime? CerEffFrmDt { get; set; }       // CER_EFF_FRM_DT
    public DateTime CerEffToDt { get; set; }         // CER_EFF_TO_DT — NOT NULL
    public decimal CerBuyExgeRate { get; set; }      // CER_BUY_EXGE_RATE — NOT NULL
    public decimal CerSellExgeRate { get; set; }     // CER_SELL_EXGE_RATE — NOT NULL
    public string CerCrUid { get; set; } = "";       // CER_CR_UID — NOT NULL
    public DateTime CerCrDt { get; set; }            // CER_CR_DT — NOT NULL
    public string? CerUpdUid { get; set; }           // CER_UPD_UID
    public DateTime? CerUpdDt { get; set; }          // CER_UPD_DT
}
