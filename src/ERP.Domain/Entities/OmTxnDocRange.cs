namespace ERP.Domain.Entities;

/// <summary>OM_TXN_DOC_RANGE — document-number range/counter per company+txn (read-only lookup).</summary>
public class OmTxnDocRange
{
    public string? TxndCompCode { get; set; }       // TXND_COMP_CODE
    public string? TxndTxnCode { get; set; }        // TXND_TXN_CODE
    public long TxndCurrNo { get; set; }            // TXND_CURR_NO
}
