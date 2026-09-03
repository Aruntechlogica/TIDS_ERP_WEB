namespace ERP.Domain.Entities;

/// <summary>Customer payment types — OM_CUST_PAY_TYPE. Lookup-only master.</summary>
public class OmCustPayType
{
    public string PayTypeCode { get; set; } = string.Empty;    // PAY_TYPE_CODE — key
    public string? PayTypeName { get; set; }                   // PAY_TYPE_NAME
    public string? PayTypeDescription { get; set; }            // PAY_TYPE_DESCRIPTION
    public string PayTypeFrzFlg { get; set; } = "N";           // PAY_TYPE_FRZ_FLG — NOT NULL
    public string? PayTypeCrUid { get; set; }
    public DateTime? PayTypeCrDt { get; set; }
    public string? PayTypeUpdUid { get; set; }
    public DateTime? PayTypeUpdDt { get; set; }
}
