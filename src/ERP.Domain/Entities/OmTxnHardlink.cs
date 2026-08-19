namespace ERP.Domain.Entities;

/// <summary>OM_TXN_HARDLINK — transaction types a document may reference from (read-only lookup).</summary>
public class OmTxnHardlink
{
    public string TxnhTxnCode { get; set; } = string.Empty; // TXNH_TXN_CODE
    public string TxnhTtCode { get; set; } = string.Empty;  // TXNH_TT_CODE
}
