namespace ERP.Domain.Entities;

/// <summary>Per-division credit tracking row for a (customer, company).
/// Populated by trigger OM_CUST_COMP_TRG_CREDIT when a division is attached.
/// Uniquely keyed on (CD_COMP_CODE, CD_CUST_CODE, CD_DIVN_CODE) but CD_DIVN_CODE
/// is nullable — mapped as HasNoKey since EF composite keys forbid nullable
/// components. Used from InvoiceController for a pre-attach clean-up delete.</summary>
public class OmCustCreditDiv
{
    public string CdCompCode { get; set; } = string.Empty; // CD_COMP_CODE — NOT NULL
    public string CdCustCode { get; set; } = string.Empty; // CD_CUST_CODE — NOT NULL
    public string? CdDivnCode { get; set; }                 // CD_DIVN_CODE
    public decimal? CdTotalCredit { get; set; }             // CD_TOTAL_CREDIT
    public decimal? CdInvoiceCredit { get; set; }           // CD_INVOICE_CREDIT
    public decimal? CdCreditUsed { get; set; }              // CD_CREDIT_USED — default 0
    public decimal? CdDiscVal { get; set; }                 // CD_DISC_VAL — default 0
    public string? CdCrUid { get; set; }                    // CD_CR_UID
    public DateTime? CdCrDt { get; set; }                   // CD_CR_DT
    public string? CdUpdUid { get; set; }                   // CD_UPD_UID
    public DateTime? CdUpdDt { get; set; }                  // CD_UPD_DT
}
