namespace ERP.Domain.Entities;

/// <summary>OM_TXN — operation transactions (read-only lookup).</summary>
public class OmTxn
{
    public string? TxnCode { get; set; }                // TXN_CODE (nullable in schema)
    public string TxnName { get; set; } = string.Empty; // TXN_NAME
    public string TxnType { get; set; } = string.Empty; // TXN_TYPE
}
