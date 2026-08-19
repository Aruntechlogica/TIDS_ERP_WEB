namespace ERP.Domain.Entities;

/// <summary>FM_TRANS_TYPE — finance transaction types (read-only lookup).</summary>
public class FmTransType
{
    public string? FttCode { get; set; }   // FTT_CODE
    public string? FttName { get; set; }   // FTT_NAME
}
