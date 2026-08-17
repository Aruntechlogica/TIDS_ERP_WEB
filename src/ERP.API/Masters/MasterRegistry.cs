using System;
using System.Collections.Generic;
using ERP.Domain.Entities;

namespace ERP.API.Masters;

/// <summary>
/// A single field on a master, described enough for the generic engine to read/write it
/// without knowing the concrete entity. Names are CLR property names on <see cref="MasterDef.EntityType"/>;
/// the actual Oracle column mapping is left to EF (ToTable/HasColumnName in ERPDbContext), so identifiers
/// never come from the client.
/// </summary>
public sealed class MasterField
{
    public MasterField(string prop, bool editable = true, bool isYnFlag = false,
                       bool isNumeric = false, bool isDate = false, string? defaultFromProp = null,
                       string? lookupMaster = null, string? lookupProp = null, string? label = null,
                       string? defaultValue = null)
    {
        Prop = prop;
        Editable = editable;
        IsYnFlag = isYnFlag;
        IsNumeric = isNumeric;
        IsDate = isDate;
        DefaultFromProp = defaultFromProp;
        LookupMaster = lookupMaster;
        LookupProp = lookupProp;
        Label = label;
        DefaultValue = defaultValue;
    }

    /// <summary>CLR property name on the entity.</summary>
    public string Prop { get; }

    /// <summary>False for the primary key on update (set once, at create).</summary>
    public bool Editable { get; }

    /// <summary>Stored as Oracle 'Y'/'N'; surfaced to the client as a bool.</summary>
    public bool IsYnFlag { get; }

    /// <summary>Numeric column (int/decimal) — parsed from JSON accordingly.</summary>
    public bool IsNumeric { get; }

    /// <summary>DATE column — the client sends/receives an ISO 'yyyy-MM-dd' string.</summary>
    public bool IsDate { get; }

    /// <summary>
    /// Copy this value from another property when the user leaves it blank. For
    /// NOT NULL columns the form doesn't expose (e.g. FM_COMPANY.COMP_HEADER, which
    /// mirrors the short name) this is what keeps the insert legal.
    /// </summary>
    public string? DefaultFromProp { get; }

    /// <summary>
    /// The master this field's value is a code from (e.g. CUST_MAIN_ACNT_CODE → mainaccount).
    /// The assistant uses it to offer real codes to choose from instead of asking the user
    /// to recall one; the value is still just a string on this entity.
    /// </summary>
    public string? LookupMaster { get; }

    /// <summary>
    /// Which property of <see cref="LookupMaster"/> holds the code. Needed when that master
    /// has a COMPOSITE key — FM_MAIN_SUB is keyed on (main, sub), so a sub-account code must
    /// be matched against MsSubAcntCode, not the first key part. Null means the key.
    /// </summary>
    public string? LookupProp { get; }

    /// <summary>
    /// Human name for prompts, when splitting the property name would read badly
    /// ("Cust Main Acnt Code"). Null falls back to the derived name.
    /// </summary>
    public string? Label { get; }

    /// <summary>
    /// Constant applied when the user leaves this blank on create — the house default for
    /// a code the user should not have to know. <see cref="DefaultFromProp"/> copies from a
    /// sibling column instead; this one is a fixed value.
    /// </summary>
    public string? DefaultValue { get; }
}

/// <summary>
/// Everything the generic <c>MasterController</c> needs to serve one master screen.
/// </summary>
public sealed class MasterDef
{
    public required Type EntityType { get; init; }

    /// <summary>
    /// The primary-key properties, in the same order the database declares the key.
    /// Most masters have one; composite keys (e.g. FM_DIVISION's COMP_CODE + DIVN_CODE)
    /// list all parts, and the API addresses a row by joining them with '~'.
    /// </summary>
    public required IReadOnlyList<string> KeyProps { get; init; }

    /// <summary>First key part — the only one for a single-column key.</summary>
    public string KeyProp => KeyProps[0];

    /// <summary>CLR property used for the human-readable label / default ordering.</summary>
    public required string DisplayProp { get; init; }

    /// <summary>All fields the API round-trips (including the key).</summary>
    public required IReadOnlyList<MasterField> Fields { get; init; }

    /// <summary>
    /// Fields a create must not omit beyond what the schema enforces. NOT NULL columns are
    /// discovered from the EF model automatically; this is for business rules the database
    /// does not state — e.g. a customer must be posted to a main and sub account even though
    /// both columns are nullable.
    /// </summary>
    public IReadOnlyList<string> RequiredProps { get; init; } = Array.Empty<string>();

    // ── Optional audit columns, stamped from the current user on write. Null when the table has none. ──
    public string? CreatedByProp { get; init; }
    public string? CreatedAtProp { get; init; }
    public string? UpdatedByProp { get; init; }
    public string? UpdatedAtProp { get; init; }

    /// <summary>
    /// The 'Y'/'N' freeze column. When set, DELETE freezes the row (flag = 'Y')
    /// instead of removing it, and frozen rows are hidden from the list unless
    /// explicitly asked for. Legacy rows are never physically deleted.
    /// </summary>
    public string? FreezeProp { get; init; }

    /// <summary>The ADM_MENU id this master is reached through — reserved for per-menu permission checks.</summary>
    public string? MenuId { get; init; }
}

/// <summary>
/// The whitelist of masters the generic engine will serve. Add an entry here (plus a frontend config and a
/// menu → route mapping) to light up a new master screen — no new controller or component required.
/// </summary>
public static class MasterRegistry
{
    public static readonly IReadOnlyDictionary<string, MasterDef> Defs =
        new Dictionary<string, MasterDef>(StringComparer.OrdinalIgnoreCase)
        {
            // ── Company (FM_COMPANY) — the legacy company master behind the company switcher. ──
            ["company"] = new MasterDef
            {
                EntityType = typeof(FmCompany),
                KeyProps = new[] { nameof(FmCompany.CompCode) },
                DisplayProp = nameof(FmCompany.CompName),
                Fields = new[]
                {
                    new MasterField(nameof(FmCompany.CompCode), editable: false),
                    new MasterField(nameof(FmCompany.CompName)),
                    new MasterField(nameof(FmCompany.CompShortName)),
                    // NOT NULL in FM_COMPANY but not on the form — mirrors the short name.
                    new MasterField(nameof(FmCompany.CompHeader), defaultFromProp: nameof(FmCompany.CompShortName)),
                    new MasterField(nameof(FmCompany.CompNameInAr)),
                    new MasterField(nameof(FmCompany.CompAdd1)),
                    new MasterField(nameof(FmCompany.CompAdd2)),
                    new MasterField(nameof(FmCompany.CompAdd3)),
                    new MasterField(nameof(FmCompany.CompVatNo)),
                    new MasterField(nameof(FmCompany.CompBackgndColor)),
                    new MasterField(nameof(FmCompany.CompFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(FmCompany.CompFrzFlag),
                CreatedByProp = nameof(FmCompany.CompCrUid),
                CreatedAtProp = nameof(FmCompany.CompCrDt),
                UpdatedByProp = nameof(FmCompany.CompUpdUid),
                UpdatedAtProp = nameof(FmCompany.CompUpdDt),
            },

            // ── Currency (FM_CURRENCY) — codes, decimals and display formatting. ──
            ["currency"] = new MasterDef
            {
                EntityType = typeof(FmCurrency),
                KeyProps = new[] { nameof(FmCurrency.CurrCode) },
                DisplayProp = nameof(FmCurrency.CurrName),
                Fields = new[]
                {
                    new MasterField(nameof(FmCurrency.CurrCode), editable: false),
                    new MasterField(nameof(FmCurrency.CurrName)),
                    new MasterField(nameof(FmCurrency.CurrDecimal), isNumeric: true),
                    new MasterField(nameof(FmCurrency.CurrUnitName)),
                    new MasterField(nameof(FmCurrency.CurrFmtMask)),
                    new MasterField(nameof(FmCurrency.CurrTaxDecimal), isNumeric: true),
                    new MasterField(nameof(FmCurrency.CurrPosDecimal), isNumeric: true),
                    new MasterField(nameof(FmCurrency.CurrFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(FmCurrency.CurrFrzFlag),
                CreatedByProp = nameof(FmCurrency.CurrCrUid),
                CreatedAtProp = nameof(FmCurrency.CurrCrDt),
                UpdatedByProp = nameof(FmCurrency.CurrUpdUid),
                UpdatedAtProp = nameof(FmCurrency.CurrUpdDt),
            },

            // ── Country (OM_COUNTRY) ──
            ["country"] = new MasterDef
            {
                EntityType = typeof(OmCountry),
                KeyProps = new[] { nameof(OmCountry.CouCode) },
                DisplayProp = nameof(OmCountry.CouName),
                Fields = new[]
                {
                    new MasterField(nameof(OmCountry.CouCode), editable: false),
                    new MasterField(nameof(OmCountry.CouName)),
                    new MasterField(nameof(OmCountry.CouShortName)),
                    new MasterField(nameof(OmCountry.CouFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmCountry.CouFrzFlag),
                CreatedByProp = nameof(OmCountry.CouCrUid),
                CreatedAtProp = nameof(OmCountry.CouCrDt),
                UpdatedByProp = nameof(OmCountry.CouUpdUid),
                UpdatedAtProp = nameof(OmCountry.CouUpdDt),
            },

            // ── City (OM_CITY) — keyed by code + country; used to populate the
            //    country-filtered City dropdowns on the Customer master. ──
            ["city"] = new MasterDef
            {
                EntityType = typeof(OmCity),
                KeyProps = new[] { nameof(OmCity.CitCode), nameof(OmCity.CitCouCode) },
                DisplayProp = nameof(OmCity.CitName),
                Fields = new[]
                {
                    new MasterField(nameof(OmCity.CitCode), editable: false),
                    new MasterField(nameof(OmCity.CitCouCode)),
                    new MasterField(nameof(OmCity.CitName)),
                    new MasterField(nameof(OmCity.CitShortName)),
                    new MasterField(nameof(OmCity.CitFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmCity.CitFrzFlag),
                CreatedByProp = nameof(OmCity.CitCrUid),
                CreatedAtProp = nameof(OmCity.CitCrDt),
                UpdatedByProp = nameof(OmCity.CitUpdUid),
                UpdatedAtProp = nameof(OmCity.CitUpdDt),
            },

            // ── Area (OM_AREA) — keyed by code + city + country; used to populate the
            //    country+city-filtered Area dropdowns on the Customer master. ──
            ["area"] = new MasterDef
            {
                EntityType = typeof(OmArea),
                KeyProps = new[] { nameof(OmArea.AreCode), nameof(OmArea.AreCitCode), nameof(OmArea.AreCouCode) },
                DisplayProp = nameof(OmArea.AreName),
                Fields = new[]
                {
                    new MasterField(nameof(OmArea.AreCode), editable: false),
                    new MasterField(nameof(OmArea.AreCitCode)),
                    new MasterField(nameof(OmArea.AreCouCode)),
                    new MasterField(nameof(OmArea.AreName)),
                    new MasterField(nameof(OmArea.AreShortName)),
                    new MasterField(nameof(OmArea.AreFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmArea.AreFrzFlag),
                CreatedByProp = nameof(OmArea.AreCrUid),
                CreatedAtProp = nameof(OmArea.AreCrDt),
                UpdatedByProp = nameof(OmArea.AreUpdUid),
                UpdatedAtProp = nameof(OmArea.AreUpdDt),
            },

            // ── Division (FM_DIVISION) — composite key: company + division code. ──
            ["division"] = new MasterDef
            {
                EntityType = typeof(FmDivision),
                KeyProps = new[] { nameof(FmDivision.CompCode), nameof(FmDivision.DivnCode) },
                DisplayProp = nameof(FmDivision.DivnName),
                Fields = new[]
                {
                    new MasterField(nameof(FmDivision.CompCode), editable: false),
                    new MasterField(nameof(FmDivision.DivnCode), editable: false),
                    new MasterField(nameof(FmDivision.DivnName)),
                    new MasterField(nameof(FmDivision.DivnShortName)),
                    new MasterField(nameof(FmDivision.DivnHeader)),
                    new MasterField(nameof(FmDivision.DivnIncharge)),
                    new MasterField(nameof(FmDivision.FrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(FmDivision.FrzFlag),
                CreatedByProp = nameof(FmDivision.DivnCrUid),
                CreatedAtProp = nameof(FmDivision.DivnCrDt),
                UpdatedByProp = nameof(FmDivision.DivnUpdUid),
                UpdatedAtProp = nameof(FmDivision.DivnUpdDt),
            },

            // ── Department (FM_DEPARTMENT) — the child of a division. Registered as a
            //    master in its own right so the Division screen's child grid can use the
            //    same generic endpoints instead of bespoke ones. ──
            ["department"] = new MasterDef
            {
                EntityType = typeof(FmDepartment),
                KeyProps = new[]
                {
                    nameof(FmDepartment.CompCode),
                    nameof(FmDepartment.DivnCode),
                    nameof(FmDepartment.DeptCode),
                },
                DisplayProp = nameof(FmDepartment.DeptName),
                Fields = new[]
                {
                    new MasterField(nameof(FmDepartment.CompCode), editable: false),
                    new MasterField(nameof(FmDepartment.DivnCode), editable: false),
                    new MasterField(nameof(FmDepartment.DeptCode), editable: false),
                    new MasterField(nameof(FmDepartment.DeptName)),
                    new MasterField(nameof(FmDepartment.DeptShortName)),
                    new MasterField(nameof(FmDepartment.DeptHeader)),
                    new MasterField(nameof(FmDepartment.DeptIncharge)),
                    new MasterField(nameof(FmDepartment.FrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(FmDepartment.FrzFlag),
                CreatedByProp = nameof(FmDepartment.DeptCrUid),
                CreatedAtProp = nameof(FmDepartment.DeptCrDt),
                UpdatedByProp = nameof(FmDepartment.DeptUpdUid),
                UpdatedAtProp = nameof(FmDepartment.DeptUpdDt),
            },

            // ── Expense (OM_EXPENSE) — expense heads and their GL account codes. ──
            ["expense"] = new MasterDef
            {
                EntityType = typeof(OmExpense),
                KeyProps = new[] { nameof(OmExpense.ExpCode) },
                DisplayProp = nameof(OmExpense.ExpName),
                Fields = new[]
                {
                    new MasterField(nameof(OmExpense.ExpCode), editable: false),
                    new MasterField(nameof(OmExpense.ExpName)),
                    new MasterField(nameof(OmExpense.ExpShortName)),
                    new MasterField(nameof(OmExpense.ExpMainAcntCode)),
                    new MasterField(nameof(OmExpense.ExpSubAcntCode)),
                    new MasterField(nameof(OmExpense.ExpAllocBy)),
                    new MasterField(nameof(OmExpense.ExpFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmExpense.ExpFrzFlag),
                // OM_EXPENSE names its update columns MOD rather than UPD.
                CreatedByProp = nameof(OmExpense.ExpCrUid),
                CreatedAtProp = nameof(OmExpense.ExpCrDt),
                UpdatedByProp = nameof(OmExpense.ExpModUid),
                UpdatedAtProp = nameof(OmExpense.ExpModDt),
            },

            // ── Main account (FM_MAIN_ACCOUNT) — the GL control accounts. ──
            ["mainaccount"] = new MasterDef
            {
                EntityType = typeof(FmMainAccount),
                KeyProps = new[] { nameof(FmMainAccount.MainAcntCode) },
                DisplayProp = nameof(FmMainAccount.MainAcntName),
                Fields = new[]
                {
                    new MasterField(nameof(FmMainAccount.MainAcntCode), editable: false),
                    new MasterField(nameof(FmMainAccount.MainAcntName)),
                    new MasterField(nameof(FmMainAccount.MainAcntShortName)),
                    new MasterField(nameof(FmMainAccount.MainAcntCatg)),
                    new MasterField(nameof(FmMainAccount.MainCtlAcntFlag)),
                    new MasterField(nameof(FmMainAccount.MainAcntType)),
                    new MasterField(nameof(FmMainAccount.MainBsLvlCode)),
                    new MasterField(nameof(FmMainAccount.MainIeLvlCode)),
                    new MasterField(nameof(FmMainAccount.MainTrnNo)),
                    new MasterField(nameof(FmMainAccount.MainDesc)),
                    new MasterField(nameof(FmMainAccount.MainOpenEntryFlag), isYnFlag: true),
                    new MasterField(nameof(FmMainAccount.MainInterCompYn), isYnFlag: true),
                    new MasterField(nameof(FmMainAccount.MainFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(FmMainAccount.MainFrzFlag),
                CreatedByProp = nameof(FmMainAccount.MainCrUid),
                CreatedAtProp = nameof(FmMainAccount.MainCrDt),
                UpdatedByProp = nameof(FmMainAccount.MainUpdUid),
                UpdatedAtProp = nameof(FmMainAccount.MainUpdDt),
            },

            // ── Valid main/sub pairings (FM_MAIN_SUB) — the lookup behind the
            //    cascading Sub Account dropdown. ──
            ["mainsub"] = new MasterDef
            {
                EntityType = typeof(FmMainSub),
                KeyProps = new[] { nameof(FmMainSub.MsMainAcntCode), nameof(FmMainSub.MsSubAcntCode) },
                DisplayProp = nameof(FmMainSub.MsSubAcntName),
                Fields = new[]
                {
                    new MasterField(nameof(FmMainSub.MsMainAcntCode), editable: false),
                    new MasterField(nameof(FmMainSub.MsSubAcntCode), editable: false),
                    new MasterField(nameof(FmMainSub.MsMainAcntName)),
                    new MasterField(nameof(FmMainSub.MsSubAcntName)),
                    new MasterField(nameof(FmMainSub.MsSubAcntShortName)),
                },
                CreatedByProp = nameof(FmMainSub.MsCrUid),
                CreatedAtProp = nameof(FmMainSub.MsCrDt),
                UpdatedByProp = nameof(FmMainSub.MsUpdUid),
                UpdatedAtProp = nameof(FmMainSub.MsUpdDt),
            },

            // ── Sub account (FM_SUB_ACCOUNT) ──
            ["subaccount"] = new MasterDef
            {
                EntityType = typeof(FmSubAccount),
                KeyProps = new[] { nameof(FmSubAccount.SubAcntCode) },
                DisplayProp = nameof(FmSubAccount.SubAcntName),
                Fields = new[]
                {
                    new MasterField(nameof(FmSubAccount.SubAcntCode), editable: false),
                    new MasterField(nameof(FmSubAccount.SubAcntName)),
                    new MasterField(nameof(FmSubAccount.SubAcntShortName)),
                    new MasterField(nameof(FmSubAccount.SubVatNo)),
                    new MasterField(nameof(FmSubAccount.SubDesc)),
                    new MasterField(nameof(FmSubAccount.SubInterCompYn), isYnFlag: true),
                    new MasterField(nameof(FmSubAccount.SubFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(FmSubAccount.SubFrzFlag),
                CreatedByProp = nameof(FmSubAccount.SubCrUid),
                CreatedAtProp = nameof(FmSubAccount.SubCrDt),
                UpdatedByProp = nameof(FmSubAccount.SubUpdUid),
                UpdatedAtProp = nameof(FmSubAccount.SubUpdDt),
            },

            // ── Reason (OM_REASON) ──
            ["reason"] = new MasterDef
            {
                EntityType = typeof(OmReason),
                KeyProps = new[] { nameof(OmReason.ResCode) },
                DisplayProp = nameof(OmReason.ResName),
                Fields = new[]
                {
                    new MasterField(nameof(OmReason.ResCode), editable: false),
                    new MasterField(nameof(OmReason.ResName)),
                    new MasterField(nameof(OmReason.ResShortName)),
                    new MasterField(nameof(OmReason.ResFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmReason.ResFrzFlag),
                CreatedByProp = nameof(OmReason.ResCrUid),
                CreatedAtProp = nameof(OmReason.ResCrDt),
                UpdatedByProp = nameof(OmReason.ResUpdUid),
                UpdatedAtProp = nameof(OmReason.ResUpdDt),
            },

            // ── Customer group type (OM_CUST_GROUP_TYPE) ──
            ["customergrouptype"] = new MasterDef
            {
                EntityType = typeof(OmCustGroupType),
                KeyProps = new[] { nameof(OmCustGroupType.CgtCode) },
                DisplayProp = nameof(OmCustGroupType.CgtName),
                Fields = new[]
                {
                    new MasterField(nameof(OmCustGroupType.CgtCode), editable: false),
                    new MasterField(nameof(OmCustGroupType.CgtName)),
                    new MasterField(nameof(OmCustGroupType.CgtShortName)),
                    new MasterField(nameof(OmCustGroupType.CgtFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmCustGroupType.CgtFrzFlag),
                CreatedByProp = nameof(OmCustGroupType.CgtCrUid),
                CreatedAtProp = nameof(OmCustGroupType.CgtCrDt),
                UpdatedByProp = nameof(OmCustGroupType.CgtUpdUid),
                UpdatedAtProp = nameof(OmCustGroupType.CgtUpdDt),
            },

            // ── Customer group (OM_CUST_GROUP) — grouped under a customer group type. ──
            ["customergroup"] = new MasterDef
            {
                EntityType = typeof(OmCustGroup),
                KeyProps = new[] { nameof(OmCustGroup.CgCode) },
                DisplayProp = nameof(OmCustGroup.CgName),
                Fields = new[]
                {
                    new MasterField(nameof(OmCustGroup.CgCode), editable: false),
                    new MasterField(nameof(OmCustGroup.CgType)),
                    new MasterField(nameof(OmCustGroup.CgName)),
                    new MasterField(nameof(OmCustGroup.CgShortName)),
                    new MasterField(nameof(OmCustGroup.CgGroupMatchAllow), isYnFlag: true),
                    new MasterField(nameof(OmCustGroup.CgGroupFocYn), isYnFlag: true),
                    new MasterField(nameof(OmCustGroup.CgFrzFlg), isYnFlag: true),
                },
                FreezeProp = nameof(OmCustGroup.CgFrzFlg),
                CreatedByProp = nameof(OmCustGroup.CgCrUid),
                CreatedAtProp = nameof(OmCustGroup.CgCrDt),
                UpdatedByProp = nameof(OmCustGroup.CgUpdUid),
                UpdatedAtProp = nameof(OmCustGroup.CgUpdDt),
            },

            // ── Customer (OM_CUSTOMER) — the main customer master, with a per-company
            //    credit-limit child (OM_CUST_COMP). ──
            ["customer"] = new MasterDef
            {
                EntityType = typeof(OmCustomer),
                KeyProps = new[] { nameof(OmCustomer.CustCode) },
                DisplayProp = nameof(OmCustomer.CustName),
                // Both columns are NULLABLE on OM_CUSTOMER, so they look optional — but
                // OM_CUSTOMER_TRG01 cascades into FM_MAIN_SUB, whose primary key is
                // (MS_MAIN_ACNT_CODE, MS_SUB_ACNT_CODE). Leave either blank and the insert
                // dies inside the trigger with ORA-01400 naming a column that is not even
                // on this screen. They are required in practice, so ask for them up front.
                RequiredProps = new[]
                {
                    nameof(OmCustomer.CustMainAcntCode),
                    nameof(OmCustomer.CustSubAcntCode),
                },
                Fields = new[]
                {
                    new MasterField(nameof(OmCustomer.CustCode), editable: false, label: "Customer Code"),
                    new MasterField(nameof(OmCustomer.CustName), label: "Customer Name"),
                    // OM_CUSTOMER_TRG01 cascades into FM_SUB_ACCOUNT, whose
                    // SUB_ACNT_SHORT_NAME is NOT NULL — a blank short name fails the
                    // insert with ORA-01400 from inside the trigger. Mirror the name.
                    new MasterField(nameof(OmCustomer.CustShortName),
                                    defaultFromProp: nameof(OmCustomer.CustName)),
                    new MasterField(nameof(OmCustomer.CustLongName)),
                    new MasterField(nameof(OmCustomer.CustParentName)),
                    new MasterField(nameof(OmCustomer.CustType)),
                    new MasterField(nameof(OmCustomer.CustCgCode)),
                    new MasterField(nameof(OmCustomer.CustCsCode)),
                    new MasterField(nameof(OmCustomer.CustDesc)),
                    // House default — customers post to 110503 unless someone picks another.
                    new MasterField(nameof(OmCustomer.CustMainAcntCode), lookupMaster: "mainaccount",
                                    label: "Main Account", defaultValue: "110503"),
                    // The sub account IS the customer: OM_CUSTOMER_TRG01 creates
                    // FM_MAIN_SUB keyed on the customer code, named after the customer.
                    new MasterField(nameof(OmCustomer.CustSubAcntCode), lookupMaster: "subaccount",
                                    lookupProp: nameof(FmMainSub.MsSubAcntCode), label: "Sub Account",
                                    defaultFromProp: nameof(OmCustomer.CustCode)),
                    new MasterField(nameof(OmCustomer.CustSmCode)),
                    new MasterField(nameof(OmCustomer.CustCompCode)),
                    new MasterField(nameof(OmCustomer.CustContact)),
                    new MasterField(nameof(OmCustomer.CustPhone)),
                    new MasterField(nameof(OmCustomer.CustTelexFax)),
                    new MasterField(nameof(OmCustomer.CustEmailid)),
                    new MasterField(nameof(OmCustomer.CustWebsite)),
                    new MasterField(nameof(OmCustomer.CustInvAdd1)),
                    new MasterField(nameof(OmCustomer.CustInvAdd2)),
                    new MasterField(nameof(OmCustomer.CustInvAdd3)),
                    new MasterField(nameof(OmCustomer.CustCouCode)),
                    new MasterField(nameof(OmCustomer.CustCitCode)),
                    new MasterField(nameof(OmCustomer.CustAreCode)),
                    new MasterField(nameof(OmCustomer.CustDelAdd1)),
                    new MasterField(nameof(OmCustomer.CustDelAdd2)),
                    new MasterField(nameof(OmCustomer.CustDelAdd3)),
                    new MasterField(nameof(OmCustomer.CustDelCouCode)),
                    new MasterField(nameof(OmCustomer.CustDelCitCode)),
                    new MasterField(nameof(OmCustomer.CustDelAreCode)),
                    new MasterField(nameof(OmCustomer.CustBldgName)),
                    new MasterField(nameof(OmCustomer.CustFlatNo)),
                    new MasterField(nameof(OmCustomer.CustRouteCode)),
                    new MasterField(nameof(OmCustomer.CustSatYn), isYnFlag: true),
                    new MasterField(nameof(OmCustomer.CustSunYn), isYnFlag: true),
                    new MasterField(nameof(OmCustomer.CustMonYn), isYnFlag: true),
                    new MasterField(nameof(OmCustomer.CustTueYn), isYnFlag: true),
                    new MasterField(nameof(OmCustomer.CustWedYn), isYnFlag: true),
                    new MasterField(nameof(OmCustomer.CustThuYn), isYnFlag: true),
                    new MasterField(nameof(OmCustomer.CustFriYn), isYnFlag: true),
                    new MasterField(nameof(OmCustomer.CustVatNo)),
                    new MasterField(nameof(OmCustomer.CustTradeLicenceNo)),
                    new MasterField(nameof(OmCustomer.CustTradeLicenseExpDt), isDate: true),
                    new MasterField(nameof(OmCustomer.CustBday), isDate: true),
                    new MasterField(nameof(OmCustomer.CustExpMth), isNumeric: true),
                    new MasterField(nameof(OmCustomer.CustRemarks)),
                    new MasterField(nameof(OmCustomer.CustCheckReqYn), isYnFlag: true),
                    new MasterField(nameof(OmCustomer.CustCreditControlYn), isYnFlag: true),
                    new MasterField(nameof(OmCustomer.CustRegularYn), isYnFlag: true),
                    new MasterField(nameof(OmCustomer.CustFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmCustomer.CustFrzFlag),
                CreatedByProp = nameof(OmCustomer.CustCrUid),
                CreatedAtProp = nameof(OmCustomer.CustCrDt),
                UpdatedByProp = nameof(OmCustomer.CustUpdUid),
                UpdatedAtProp = nameof(OmCustomer.CustUpdDt),
            },

            // ── Customer → company credit limit (OM_CUST_COMP). ──
            ["customercomp"] = new MasterDef
            {
                EntityType = typeof(OmCustComp),
                KeyProps = new[] { nameof(OmCustComp.CcoCustCode), nameof(OmCustComp.CcoCompCode) },
                DisplayProp = nameof(OmCustComp.CcoCompCode),
                Fields = new[]
                {
                    new MasterField(nameof(OmCustComp.CcoCustCode), editable: false),
                    new MasterField(nameof(OmCustComp.CcoCompCode), editable: false),
                    new MasterField(nameof(OmCustComp.CcoCreditLimit), isNumeric: true),
                    new MasterField(nameof(OmCustComp.CcoCreditUsed), isNumeric: true),
                    new MasterField(nameof(OmCustComp.CcoFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmCustComp.CcoFrzFlag),
                CreatedByProp = nameof(OmCustComp.CcoCrUid),
                CreatedAtProp = nameof(OmCustComp.CcoCrDt),
                UpdatedByProp = nameof(OmCustComp.CcoUpdUid),
                UpdatedAtProp = nameof(OmCustComp.CcoUpdDt),
            },


            // ── Terms (OM_TERM) — payment terms with up to four instalment blocks. ──
            ["term"] = new MasterDef
            {
                EntityType = typeof(OmTerm),
                KeyProps = new[] { nameof(OmTerm.TermCode) },
                DisplayProp = nameof(OmTerm.TermName),
                Fields = new[]
                {
                    new MasterField(nameof(OmTerm.TermCode), editable: false),
                    new MasterField(nameof(OmTerm.TermShortName)),
                    new MasterField(nameof(OmTerm.TermName)),
                    new MasterField(nameof(OmTerm.TermDays), isNumeric: true),
                    new MasterField(nameof(OmTerm.TermGraceDays), isNumeric: true),
                    new MasterField(nameof(OmTerm.TermFixedDueDt), isDate: true),
                    new MasterField(nameof(OmTerm.TermDueCalcFrom)),
                    new MasterField(nameof(OmTerm.TermLeadTime), isNumeric: true),
                    new MasterField(nameof(OmTerm.TermPdcGraceDays), isNumeric: true),
                    new MasterField(nameof(OmTerm.TermLcMandatoryYn), isYnFlag: true),
                    new MasterField(nameof(OmTerm.TermLpoMandatoryYn), isYnFlag: true),
                    new MasterField(nameof(OmTerm.TermCreditBalYn), isYnFlag: true),
                    new MasterField(nameof(OmTerm.TermPaymentPerc1), isNumeric: true),
                    new MasterField(nameof(OmTerm.TermAddMonths1), isNumeric: true),
                    new MasterField(nameof(OmTerm.TermCalFiscal1)),
                    new MasterField(nameof(OmTerm.TermCreditDays1), isNumeric: true),
                    new MasterField(nameof(OmTerm.TermCbPdcNormal1)),
                    new MasterField(nameof(OmTerm.TermPaymentPerc2), isNumeric: true),
                    new MasterField(nameof(OmTerm.TermAddMonths2), isNumeric: true),
                    new MasterField(nameof(OmTerm.TermCalFiscal2)),
                    new MasterField(nameof(OmTerm.TermCreditDays2), isNumeric: true),
                    new MasterField(nameof(OmTerm.TermCbPdcNormal2)),
                    new MasterField(nameof(OmTerm.TermPaymentPerc3), isNumeric: true),
                    new MasterField(nameof(OmTerm.TermAddMonths3), isNumeric: true),
                    new MasterField(nameof(OmTerm.TermCalFiscal3)),
                    new MasterField(nameof(OmTerm.TermCreditDays3), isNumeric: true),
                    new MasterField(nameof(OmTerm.TermCbPdcNormal3)),
                    new MasterField(nameof(OmTerm.TermPaymentPerc4), isNumeric: true),
                    new MasterField(nameof(OmTerm.TermAddMonths4), isNumeric: true),
                    new MasterField(nameof(OmTerm.TermCalFiscal4)),
                    new MasterField(nameof(OmTerm.TermCreditDays4), isNumeric: true),
                    new MasterField(nameof(OmTerm.TermCbPdcNormal4)),
                    new MasterField(nameof(OmTerm.TermBlName)),
                    new MasterField(nameof(OmTerm.TermBlShortName)),
                    new MasterField(nameof(OmTerm.TermFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmTerm.TermFrzFlag),
                CreatedByProp = nameof(OmTerm.TermCrUid),
                CreatedAtProp = nameof(OmTerm.TermCrDt),
                UpdatedByProp = nameof(OmTerm.TermUpdUid),
                UpdatedAtProp = nameof(OmTerm.TermUpdDt),
            },

            // ── Salesman (OM_SALESMAN) ──
            ["salesman"] = new MasterDef
            {
                EntityType = typeof(OmSalesman),
                KeyProps = new[] { nameof(OmSalesman.SmCode) },
                DisplayProp = nameof(OmSalesman.SmName),
                Fields = new[]
                {
                    new MasterField(nameof(OmSalesman.SmCode), editable: false),
                    new MasterField(nameof(OmSalesman.SmName)),
                    new MasterField(nameof(OmSalesman.SmDesc)),
                    new MasterField(nameof(OmSalesman.SmShortName)),
                    new MasterField(nameof(OmSalesman.SmSupervisorCode)),
                    new MasterField(nameof(OmSalesman.SmEmpCode)),
                    new MasterField(nameof(OmSalesman.SmDeviceId)),
                    new MasterField(nameof(OmSalesman.SmAuthPin)),
                    new MasterField(nameof(OmSalesman.SmFrzFlagDt), isDate: true),
                    new MasterField(nameof(OmSalesman.SmFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmSalesman.SmFrzFlag),
                CreatedByProp = nameof(OmSalesman.SmCrUid),
                CreatedAtProp = nameof(OmSalesman.SmCrDt),
                UpdatedByProp = nameof(OmSalesman.SmUpdUid),
                UpdatedAtProp = nameof(OmSalesman.SmUpdDt),
            },

            // ── Salesman → company assignment (OM_SALESMAN_COMP). Registered so the
            //    Salesman screen's child grid can use the generic endpoints. ──
            ["salesmancomp"] = new MasterDef
            {
                EntityType = typeof(OmSalesmanComp),
                KeyProps = new[] { nameof(OmSalesmanComp.SmcCode), nameof(OmSalesmanComp.SmcCompCode) },
                DisplayProp = nameof(OmSalesmanComp.SmcCompCode),
                Fields = new[]
                {
                    new MasterField(nameof(OmSalesmanComp.SmcCode), editable: false),
                    new MasterField(nameof(OmSalesmanComp.SmcCompCode), editable: false),
                    new MasterField(nameof(OmSalesmanComp.SmcFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmSalesmanComp.SmcFrzFlag),
                CreatedByProp = nameof(OmSalesmanComp.SmcCrUid),
                CreatedAtProp = nameof(OmSalesmanComp.SmcCrDt),
                UpdatedByProp = nameof(OmSalesmanComp.SmcUpdUid),
                UpdatedAtProp = nameof(OmSalesmanComp.SmcUpdDt),
            },

            // ── Salesman → company → division assignment (OM_SALESMAN_COMP_DIVN). ──
            ["salesmancompdivn"] = new MasterDef
            {
                EntityType = typeof(OmSalesmanCompDivn),
                KeyProps = new[]
                {
                    nameof(OmSalesmanCompDivn.SmcdCode),
                    nameof(OmSalesmanCompDivn.SmcdCompCode),
                    nameof(OmSalesmanCompDivn.SmcdDivnCode),
                },
                DisplayProp = nameof(OmSalesmanCompDivn.SmcdDivnCode),
                Fields = new[]
                {
                    new MasterField(nameof(OmSalesmanCompDivn.SmcdCode), editable: false),
                    new MasterField(nameof(OmSalesmanCompDivn.SmcdCompCode), editable: false),
                    new MasterField(nameof(OmSalesmanCompDivn.SmcdDivnCode), editable: false),
                    new MasterField(nameof(OmSalesmanCompDivn.SmcdFrzFlagDt), isDate: true),
                    new MasterField(nameof(OmSalesmanCompDivn.SmcdFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmSalesmanCompDivn.SmcdFrzFlag),
                CreatedByProp = nameof(OmSalesmanCompDivn.SmcdCrUid),
                CreatedAtProp = nameof(OmSalesmanCompDivn.SmcdCrDt),
                UpdatedByProp = nameof(OmSalesmanCompDivn.SmcdUpdUid),
                UpdatedAtProp = nameof(OmSalesmanCompDivn.SmcdUpdDt),
            },
        };

    public static bool TryGet(string key, out MasterDef def)
    {
        if (Defs.TryGetValue(key, out var found))
        {
            def = found;
            return true;
        }
        def = null!;
        return false;
    }
}
