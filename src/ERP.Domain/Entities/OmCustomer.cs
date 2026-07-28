namespace ERP.Domain.Entities;

/// <summary>
/// Customer master — OM_CUSTOMER. A wide legacy table; only the fields the web form
/// exposes are mapped. CUST_SYS_ID (identity) and CUST_ROW_VER are left unmapped.
/// </summary>
public class OmCustomer
{
    public string CustCode { get; set; } = string.Empty;   // CUST_CODE — key
    public string CustName { get; set; } = string.Empty;   // CUST_NAME — NOT NULL
    public string? CustShortName { get; set; }             // CUST_SHORT_NAME
    public string? CustLongName { get; set; }              // CUST_LONG_NAME
    public string? CustParentName { get; set; }            // CUST_PARENT_NAME
    public string? CustType { get; set; }                  // CUST_TYPE → OM_CUST_GROUP_TYPE
    public string? CustCgCode { get; set; }                // CUST_CG_CODE → OM_CUST_GROUP
    public string? CustMainAcntCode { get; set; }          // CUST_MAIN_ACNT_CODE → FM_MAIN_ACCOUNT
    public string? CustSubAcntCode { get; set; }           // CUST_SUB_ACNT_CODE
    public string? CustDesc { get; set; }                  // CUST_DESC
    public string? CustCsCode { get; set; }                // CUST_CS_CODE — customer class

    // ── Contact ──
    public string? CustContact { get; set; }               // CUST_CONTACT
    public string? CustPhone { get; set; }                 // CUST_PHONE
    public string? CustTelexFax { get; set; }              // CUST_TELEX_FAX
    public string? CustEmailid { get; set; }               // CUST_EMAILID
    public string? CustWebsite { get; set; }               // CUST_WEBSITE

    // ── Invoice address ──
    public string? CustInvAdd1 { get; set; }               // CUST_INV_ADD_1
    public string? CustInvAdd2 { get; set; }               // CUST_INV_ADD_2
    public string? CustInvAdd3 { get; set; }               // CUST_INV_ADD_3
    public string? CustCouCode { get; set; }               // CUST_COU_CODE → OM_COUNTRY
    public string? CustCitCode { get; set; }               // CUST_CIT_CODE
    public string? CustAreCode { get; set; }               // CUST_ARE_CODE

    // ── Delivery address ──
    public string? CustDelAdd1 { get; set; }               // CUST_DEL_ADD_1
    public string? CustDelAdd2 { get; set; }               // CUST_DEL_ADD_2
    public string? CustDelAdd3 { get; set; }               // CUST_DEL_ADD_3
    public string? CustDelCouCode { get; set; }            // CUST_DEL_COU_CODE
    public string? CustDelCitCode { get; set; }            // CUST_DEL_CIT_CODE
    public string? CustDelAreCode { get; set; }            // CUST_DEL_ARE_CODE
    public string? CustBldgName { get; set; }              // CUST_BLDG_NAME
    public string? CustFlatNo { get; set; }                // CUST_FLAT_NO

    // ── Visit days ──
    public string? CustSatYn { get; set; }
    public string? CustSunYn { get; set; }
    public string? CustMonYn { get; set; }
    public string? CustTueYn { get; set; }
    public string? CustWedYn { get; set; }
    public string? CustThuYn { get; set; }
    public string? CustFriYn { get; set; }
    public string? CustRouteCode { get; set; }             // CUST_ROUTE_CODE
    public string? CustSmCode { get; set; }                // CUST_SM_CODE → OM_SALESMAN

    // ── Tax & licence ──
    public string? CustVatNo { get; set; }                 // CUST_VAT_NO
    public string? CustTradeLicenceNo { get; set; }        // CUST_TRADE_LICENCE_NO
    public DateTime? CustTradeLicenseExpDt { get; set; }   // CUST_TRADE_LICENSE_EXP_DT
    public DateTime? CustBday { get; set; }                // CUST_BDAY

    // ── Options (Y/N flags) ──
    public string? CustCheckReqYn { get; set; }            // CUST_CHECK_REQ_YN
    public string? CustCreditControlYn { get; set; }       // CUST_CREDIT_CONTROL_YN — default 'N'
    public string? CustRegularYn { get; set; }             // CUST_REGULAR_YN — default 'N'
    public int? CustExpMth { get; set; }                   // CUST_EXP_MTH
    public string? CustCompCode { get; set; }              // CUST_COMP_CODE → FM_COMPANY
    public string? CustRemarks { get; set; }               // CUST_REMARKS
    public string? CustFrzFlag { get; set; }               // CUST_FRZ_FLAG — default 'N'

    // ── Audit (CUST_CR_UID NOT NULL, default 'ADMIN') ──
    public string? CustCrUid { get; set; }
    public DateTime? CustCrDt { get; set; }
    public string? CustUpdUid { get; set; }
    public DateTime? CustUpdDt { get; set; }
}
