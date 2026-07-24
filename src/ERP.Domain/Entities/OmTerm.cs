namespace ERP.Domain.Entities;

/// <summary>
/// Payment terms master (OM_TERM). Carries up to four instalment blocks, each with
/// its own percentage, credit days and posting basis.
/// </summary>
public class OmTerm
{
    public string TermCode { get; set; } = string.Empty;   // TERM_CODE — key
    public string? TermShortName { get; set; }             // TERM_SHORT_NAME — NOT NULL
    public string TermName { get; set; } = string.Empty;   // TERM_NAME — NOT NULL, 2000 chars

    // ── Due-date calculation ──
    public int? TermDays { get; set; }                     // TERM_DAYS
    public int? TermGraceDays { get; set; }                // TERM_GRACE_DAYS — NOT NULL
    public DateTime? TermFixedDueDt { get; set; }          // TERM_FIXED_DUE_DT
    public string? TermDueCalcFrom { get; set; }           // TERM_DUE_CALC_FROM — NOT NULL
    public int? TermLeadTime { get; set; }                 // TERM_LEAD_TIME — NOT NULL
    public int? TermPdcGraceDays { get; set; }             // TERM_PDC_GRACE_DAYS — NOT NULL

    // ── Controls (Y/N) ──
    public string? TermLcMandatoryYn { get; set; }         // TERM_LC_MANDATORY_YN — NOT NULL
    public string? TermLpoMandatoryYn { get; set; }        // TERM_LPO_MANDATORY_YN — NOT NULL
    public string? TermCreditBalYn { get; set; }           // TERM_CREDIT_BAL_YN — NOT NULL

    // ── Instalment 1 ──
    public int? TermPaymentPerc1 { get; set; }      // TERM_PAYMENT_PERC_1
    public int? TermAddMonths1 { get; set; }         // TERM_ADD_MONTHS_1
    public string? TermCalFiscal1 { get; set; }      // TERM_CAL_FISCAL_1
    public int? TermCreditDays1 { get; set; }        // TERM_CREDIT_DAYS_1
    public string? TermCbPdcNormal1 { get; set; }    // TERM_CB_PDC_NORMAL_1

    // ── Instalment 2 ──
    public int? TermPaymentPerc2 { get; set; }      // TERM_PAYMENT_PERC_2
    public int? TermAddMonths2 { get; set; }         // TERM_ADD_MONTHS_2
    public string? TermCalFiscal2 { get; set; }      // TERM_CAL_FISCAL_2
    public int? TermCreditDays2 { get; set; }        // TERM_CREDIT_DAYS_2
    public string? TermCbPdcNormal2 { get; set; }    // TERM_CB_PDC_NORMAL_2

    // ── Instalment 3 ──
    public int? TermPaymentPerc3 { get; set; }      // TERM_PAYMENT_PERC_3
    public int? TermAddMonths3 { get; set; }         // TERM_ADD_MONTHS_3
    public string? TermCalFiscal3 { get; set; }      // TERM_CAL_FISCAL_3
    public int? TermCreditDays3 { get; set; }        // TERM_CREDIT_DAYS_3
    public string? TermCbPdcNormal3 { get; set; }    // TERM_CB_PDC_NORMAL_3

    // ── Instalment 4 ──
    public int? TermPaymentPerc4 { get; set; }      // TERM_PAYMENT_PERC_4
    public int? TermAddMonths4 { get; set; }         // TERM_ADD_MONTHS_4
    public string? TermCalFiscal4 { get; set; }      // TERM_CAL_FISCAL_4
    public int? TermCreditDays4 { get; set; }        // TERM_CREDIT_DAYS_4
    public string? TermCbPdcNormal4 { get; set; }    // TERM_CB_PDC_NORMAL_4

    public string? TermFrzFlag { get; set; }               // TERM_FRZ_FLAG — NOT NULL

    // ── Bilingual labels ──
    public string? TermBlName { get; set; }                // TERM_BL_NAME
    public string? TermBlShortName { get; set; }           // TERM_BL_SHORT_NAME

    // ── Audit (TERM_CR_DT / TERM_CR_UID are NOT NULL) ──
    public DateTime? TermCrDt { get; set; }
    public string? TermCrUid { get; set; }
    public string? TermUpdUid { get; set; }
    public DateTime? TermUpdDt { get; set; }
}
