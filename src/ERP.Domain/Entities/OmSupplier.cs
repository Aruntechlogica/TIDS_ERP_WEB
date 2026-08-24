namespace ERP.Domain.Entities;

/// <summary>Supplier master — OM_SUPPLIER.</summary>
public class OmSupplier
{
    public string SuppCode { get; set; } = string.Empty;         // SUPP_CODE — key
    public string SuppMainAcntCode { get; set; } = string.Empty; // SUPP_MAIN_ACNT_CODE — NOT NULL (AP control account)
    public string SuppName { get; set; } = string.Empty;         // SUPP_NAME — NOT NULL
    public string SuppShortName { get; set; } = string.Empty;    // SUPP_SHORT_NAME — NOT NULL
    public string? SuppLongName { get; set; }                    // SUPP_LONG_NAME
    public string? SuppChequeName { get; set; }                  // SUPP_CHEQUE_NAME
    public string? SuppAdd1 { get; set; }                        // SUPP_ADD_1
    public string? SuppAdd2 { get; set; }                        // SUPP_ADD_2
    public string? SuppAdd3 { get; set; }                        // SUPP_ADD_3
    public string? SuppContact { get; set; }                     // SUPP_CONTACT
    public string? SuppPhone { get; set; }                       // SUPP_PHONE
    public string? SuppTelexFax { get; set; }                    // SUPP_TELEX_FAX
    public string? SuppEmail { get; set; }                       // SUPP_EMAIL
    public decimal? SuppCrLmtAmt { get; set; }                   // SUPP_CR_LMT_AMT
    public int? SuppCrLmtDays { get; set; }                      // SUPP_CR_LMT_DAYS
    public string SuppCouCode { get; set; } = string.Empty;      // SUPP_COU_CODE — NOT NULL
    public string SuppCitCode { get; set; } = string.Empty;      // SUPP_CIT_CODE — NOT NULL
    public string SuppAreCode { get; set; } = string.Empty;      // SUPP_ARE_CODE — NOT NULL
    public string SuppScCode { get; set; } = string.Empty;       // SUPP_SC_CODE — NOT NULL → OM_SUPP_CATEGORY
    public string? SuppBankAcnt { get; set; }                    // SUPP_BANK_ACNT
    public string? SuppBankName { get; set; }                    // SUPP_BANK_NAME
    public string? SuppBankBranch { get; set; }                  // SUPP_BANK_BRANCH
    public string? SuppRemarks { get; set; }                     // SUPP_REMARKS
    public string? SuppFrzFlag { get; set; }                     // SUPP_FRZ_FLAG — NOT NULL, default 'N'
    public string? SuppVatNo { get; set; }                       // SUPP_VAT_NO

    // ── Audit (SUPP_CR_UID / SUPP_CR_DT are NOT NULL) ──
    public string? SuppCrUid { get; set; }
    public DateTime? SuppCrDt { get; set; }
    public string? SuppUpdUid { get; set; }
    public DateTime? SuppUpdDt { get; set; }
}
