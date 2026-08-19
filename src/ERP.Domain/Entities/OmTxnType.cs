namespace ERP.Domain.Entities;

/// <summary>OM_TXN_TYPE — operation transaction types (read-only lookup).</summary>
public class OmTxnType
{
    public string TtCode { get; set; } = string.Empty;  // TT_CODE
    public string TtDesc { get; set; } = string.Empty;  // TT_DESC
}
