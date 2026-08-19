namespace ERP.Domain.Entities;

/// <summary>OM_TXN_LINK — previous txn codes a document may reference (read-only lookup).</summary>
public class OmTxnLink
{
    public string? TxnlTxnCode { get; set; }       // TXNL_TXN_CODE
    public string? TxnlPrevTxnCode { get; set; }   // TXNL_PREV_TXN_CODE
}
