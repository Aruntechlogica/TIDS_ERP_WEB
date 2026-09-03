namespace ERP.Domain.Entities;

/// <summary>Customer × company × division attachment (OM_CUST_COMP_DIVN).
/// Drives which customers can be used on a given (company, division), plus per-
/// division credit limits, black/grey-listing, and default salesman / price list.</summary>
public class OmCustCompDivn
{
    // ── Composite key: (comp, cust, divn) — one row per (comp, cust, divn). ──
    public string CcdoCompCode { get; set; } = string.Empty; // CCDO_COMP_CODE
    public string CcdoCustCode { get; set; } = string.Empty; // CCDO_CUST_CODE
    public string CcdoDivnCode { get; set; } = string.Empty; // CCDO_DIVN_CODE

    public string CcdoSmCode { get; set; } = string.Empty;   // CCDO_SM_CODE — NOT NULL
    public string? CcdoPlCode { get; set; }                  // CCDO_PL_CODE
    public int CcdoPlSearchLvl { get; set; }                 // CCDO_PL_SEARCH_LVL — NOT NULL
    public string? CcdoCsCode { get; set; }                  // CCDO_CS_CODE
    public string? CcdoScsCode { get; set; }                 // CCDO_SCS_CODE
    public string? CcdoTypCode { get; set; }                 // CCDO_TYP_CODE
    public string? CcdoPayType { get; set; }                 // CCDO_PAY_TYPE — 'CR' etc.
    public short? CcdoExpMth { get; set; }                   // CCDO_EXP_MTH
    public decimal CcdoCreditLimit { get; set; }             // CCDO_CREDIT_LIMIT — NOT NULL
    public decimal? CcdoCreditLimitInv { get; set; }         // CCDO_CREDIT_LIMIT_INV
    public int? CcdoCreditLimitMth { get; set; }             // CCDO_CREDIT_LIMIT_MTH
    public decimal? CcdoCreditUsed { get; set; }             // CCDO_CREDIT_USED
    public decimal? CcdoDiscPercentInv { get; set; }         // CCDO_DISC_PERCENT_INV
    public decimal? CcdoDiscValInv { get; set; }             // CCDO_DISC_VAL_INV
    public string CcdoBlackListedYn { get; set; } = "N";     // CCDO_BLACK_LISTED_YN — NOT NULL
    public string CcdoGreyListedYn { get; set; } = "N";      // CCDO_GREY_LISTED_YN — NOT NULL
    public string CcdoFrzFlag { get; set; } = "N";           // CCDO_FRZ_FLAG — NOT NULL

    // ── Audit ──
    public string CcdoCrUid { get; set; } = string.Empty;    // CCDO_CR_UID — NOT NULL
    public DateTime CcdoCrDt { get; set; }                    // CCDO_CR_DT — NOT NULL
    public string? CcdoUpdUid { get; set; }                   // CCDO_UPD_UID
    public DateTime? CcdoUpdDt { get; set; }                  // CCDO_UPD_DT

    public string? CcdoRouteCode { get; set; }                // CCDO_ROUTE_CODE
    public long? CcdoRouteSysId { get; set; }                 // CCDO_ROUTE_SYS_ID
    public long? CcdoSeq { get; set; }                        // CCDO_SEQ
}
