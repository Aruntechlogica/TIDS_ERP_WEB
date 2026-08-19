namespace ERP.Domain.Entities;

/// <summary>FM_TRANSACTION — finance transactions (read-only lookup).</summary>
public class FmTransaction
{
    public string? TranCode { get; set; }               // TRAN_CODE
    public string TranName { get; set; } = string.Empty; // TRAN_NAME
    public string TranType { get; set; } = string.Empty; // TRAN_TYPE
}
