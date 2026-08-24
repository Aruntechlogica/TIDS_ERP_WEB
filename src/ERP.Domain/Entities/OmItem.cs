namespace ERP.Domain.Entities;

/// <summary>Item master — OM_ITEM.</summary>
public class OmItem
{
    public string ItemCode { get; set; } = string.Empty;  // ITEM_CODE — key, NOT NULL
    public string? ItemName { get; set; }                 // ITEM_NAME
    public string? ItemShortName { get; set; }            // ITEM_SHORT_NAME
    public string? ItemLongName1 { get; set; }            // ITEM_LONG_NAME_1
    public string? ItemLongName2 { get; set; }            // ITEM_LONG_NAME_2
    public string? ItemIgCode { get; set; }               // ITEM_IG_CODE → OM_ITEM_GROUP
    public string? ItemIsgCode { get; set; }              // ITEM_ISG_CODE → OM_ITEM_SUB_GROUP
    public string? ItemItCode { get; set; }               // ITEM_IT_CODE → OM_ITEM_TYPE
    public string? ItemIstCode { get; set; }              // ITEM_IST_CODE → OM_ITEM_SUB_TYPE
    public string? ItemEqmtCode { get; set; }             // ITEM_EQMT_CODE
    public string? ItemSeqmtCode { get; set; }            // ITEM_SEQMT_CODE
    public string? ItemMakeCode { get; set; }             // ITEM_MAKE_CODE
    public string? ItemUomCode { get; set; }              // ITEM_UOM_CODE — base UOM
    public string? ItemCategory { get; set; }             // ITEM_CATEGORY — default '0'
    public int? ItemShelfMth { get; set; }                // ITEM_SHELF_MTH
    public string? ItemAbc { get; set; }                  // ITEM_ABC — A/B/C class
    public string? ItemVed { get; set; }                  // ITEM_VED — V/E/D class
    public int? ItemMinStk { get; set; }                  // ITEM_MIN_STK
    public int? ItemMaxStk { get; set; }                  // ITEM_MAX_STK
    public int? ItemRordLvl { get; set; }                 // ITEM_RORD_LVL
    public int? ItemRordQty { get; set; }                 // ITEM_RORD_QTY
    public int? ItemLeadTime { get; set; }                // ITEM_LEAD_TIME
    public decimal? ItemGrossWt { get; set; }             // ITEM_GROSS_WT
    public decimal? ItemNetWt { get; set; }               // ITEM_NET_WT
    public decimal? ItemVol { get; set; }                 // ITEM_VOL
    public decimal? ItemPurPrice { get; set; }            // ITEM_PUR_PRICE
    public string? ItemBatchYn { get; set; }              // ITEM_BATCH_YN
    public string? ItemSupersededYn { get; set; }         // ITEM_SUPERSEDED_YN
    public string? ItemSnoYn { get; set; }                // ITEM_SNO_YN
    public string? ItemFrzFlag { get; set; }              // ITEM_FRZ_FLAG
    public string ItemMultiFlag { get; set; } = "N";      // ITEM_MULTI_FLAG — NOT NULL, default 'N'
    public string? ItemCompCode { get; set; }             // ITEM_COMP_CODE
    public decimal? ItemMrktngCost { get; set; }          // ITEM_MRKTNG_COST
    public string? ItemDesc { get; set; }                 // ITEM_DESC
    public decimal? ItemWac { get; set; }                 // ITEM_WAC
    public string? ItemArabic { get; set; }               // ITEM_ARABIC (NVARCHAR2)
    public decimal? ItemVatPerc { get; set; }             // ITEM_VAT_PERC
    public decimal? ItemVatVal { get; set; }              // ITEM_VAT_VAL
    public string? ItemExpiryYn { get; set; }             // ITEM_EXPIRY_YN — default 'N'
    public DateTime? ItemExpDate { get; set; }            // ITEM_EXP_DATE
    public string? ItemBrand { get; set; }                // ITEM_BRAND

    // ── Audit (ITEM_CR_DT defaults to SYSDATE) ──
    public string? ItemCrUid { get; set; }
    public DateTime? ItemCrDt { get; set; }
    public string? ItemUpdUid { get; set; }
    public DateTime? ItemUpdDt { get; set; }
}
