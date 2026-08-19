namespace ERP.Domain.Entities;

/// <summary>
/// OS_LOCN_CURR_STK — current stock per company/location/item. This is a database
/// VIEW (aggregates confirmed month stock + unconfirmed movements), mapped read-only.
/// </summary>
public class OsLocnCurrStk
{
    public string? LcsCompCode { get; set; }    // LCS_COMP_CODE
    public string? LcsLocnCode { get; set; }    // LCS_LOCN_CODE
    public string? LcsItemCode { get; set; }    // LCS_ITEM_CODE
    public decimal LcsStkQtyBu { get; set; }    // LCS_STK_QTY_BU
    public decimal LcsRcvdQtyBu { get; set; }   // LCS_RCVD_QTY_BU
    public decimal LcsIssdQtyBu { get; set; }   // LCS_ISSD_QTY_BU
    public decimal LcsResvQtyBu { get; set; }   // LCS_RESV_QTY_BU
}
