namespace ERP.Domain.Entities;

/// <summary>Transaction ↔ division mapping (OM_TXN_DIVISION). Restricts which
/// divisions are usable on a given transaction code within a company.</summary>
public class OmTxnDivision
{
    public string TxnCode { get; set; } = string.Empty;      // TXND_TXN_CODE
    public string DivnCode { get; set; } = string.Empty;     // TXND_DIVN_CODE
    public string DivnCompCode { get; set; } = string.Empty; // TXND_DIVN_COMP_CODE — NOT NULL
    public string? FrzFlag { get; set; }                     // TXND_FRZ_FLAG, 'Y'/'N'

    // ── Audit ──
    public string? TxndCrUid { get; set; }
    public DateTime? TxndCrDt { get; set; }
    public string? TxndUpdUid { get; set; }
    public DateTime? TxndUpdDt { get; set; }
}
