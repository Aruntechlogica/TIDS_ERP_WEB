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
    /// Optional subset of <see cref="Fields"/> props to return from the LIST endpoint —
    /// just what the grid shows. Keeps the list response small for wide tables (e.g.
    /// OM_ITEM has 40+ columns, several of them large text). Null returns every field.
    /// </summary>
    public IReadOnlyList<string>? ListProps { get; init; }

    /// <summary>
    /// A numeric key column the DB fills with a surrogate id (no sequence wired). When
    /// set, this key part is NOT required from the client on create — the server
    /// assigns MAX(col)+1. Used for OM_ITEM_UOM_BARCODE.IUB_SYS_ID.
    /// </summary>
    public string? GeneratedKeyProp { get; init; }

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

            // ── Supplier category (OM_SUPP_CATEGORY) — code/name/short-name master. ──
            ["suppliercategory"] = new MasterDef
            {
                EntityType = typeof(OmSuppCategory),
                KeyProps = new[] { nameof(OmSuppCategory.ScCode) },
                DisplayProp = nameof(OmSuppCategory.ScName),
                Fields = new[]
                {
                    new MasterField(nameof(OmSuppCategory.ScCode), editable: false),
                    new MasterField(nameof(OmSuppCategory.ScName)),
                    new MasterField(nameof(OmSuppCategory.ScShortName)),
                    new MasterField(nameof(OmSuppCategory.ScFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmSuppCategory.ScFrzFlag),
                CreatedByProp = nameof(OmSuppCategory.ScCrUid),
                CreatedAtProp = nameof(OmSuppCategory.ScCrDt),
                UpdatedByProp = nameof(OmSuppCategory.ScUpdUid),
                UpdatedAtProp = nameof(OmSuppCategory.ScUpdDt),
            },

            // ── Supplier (OM_SUPPLIER). Country/city/area/category and the AP main
            //    account are all NOT NULL, so they are required. Short name mirrors the
            //    name and the main account defaults to the supplier code when left blank. ──
            ["supplier"] = new MasterDef
            {
                EntityType = typeof(OmSupplier),
                KeyProps = new[] { nameof(OmSupplier.SuppCode) },
                DisplayProp = nameof(OmSupplier.SuppName),
                RequiredProps = new[]
                {
                    nameof(OmSupplier.SuppMainAcntCode),
                    nameof(OmSupplier.SuppCouCode),
                    nameof(OmSupplier.SuppCitCode),
                    nameof(OmSupplier.SuppAreCode),
                    nameof(OmSupplier.SuppScCode),
                },
                Fields = new[]
                {
                    new MasterField(nameof(OmSupplier.SuppCode), editable: false, label: "Supplier Code"),
                    new MasterField(nameof(OmSupplier.SuppMainAcntCode), lookupMaster: "mainaccount", label: "Main Account"),
                    new MasterField(nameof(OmSupplier.SuppName), label: "Supplier Name"),
                    new MasterField(nameof(OmSupplier.SuppShortName), defaultFromProp: nameof(OmSupplier.SuppName)),
                    new MasterField(nameof(OmSupplier.SuppLongName)),
                    new MasterField(nameof(OmSupplier.SuppChequeName)),
                    new MasterField(nameof(OmSupplier.SuppScCode), lookupMaster: "suppliercategory", label: "Category"),
                    new MasterField(nameof(OmSupplier.SuppContact)),
                    new MasterField(nameof(OmSupplier.SuppPhone)),
                    new MasterField(nameof(OmSupplier.SuppTelexFax)),
                    new MasterField(nameof(OmSupplier.SuppEmail)),
                    new MasterField(nameof(OmSupplier.SuppCrLmtAmt), isNumeric: true),
                    new MasterField(nameof(OmSupplier.SuppCrLmtDays), isNumeric: true),
                    new MasterField(nameof(OmSupplier.SuppAdd1)),
                    new MasterField(nameof(OmSupplier.SuppAdd2)),
                    new MasterField(nameof(OmSupplier.SuppAdd3)),
                    new MasterField(nameof(OmSupplier.SuppCouCode)),
                    new MasterField(nameof(OmSupplier.SuppCitCode)),
                    new MasterField(nameof(OmSupplier.SuppAreCode)),
                    new MasterField(nameof(OmSupplier.SuppBankAcnt)),
                    new MasterField(nameof(OmSupplier.SuppBankName)),
                    new MasterField(nameof(OmSupplier.SuppBankBranch)),
                    new MasterField(nameof(OmSupplier.SuppVatNo)),
                    new MasterField(nameof(OmSupplier.SuppRemarks)),
                    new MasterField(nameof(OmSupplier.SuppFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmSupplier.SuppFrzFlag),
                CreatedByProp = nameof(OmSupplier.SuppCrUid),
                CreatedAtProp = nameof(OmSupplier.SuppCrDt),
                UpdatedByProp = nameof(OmSupplier.SuppUpdUid),
                UpdatedAtProp = nameof(OmSupplier.SuppUpdDt),
            },

            // ── Supplier → bank accounts (OM_SUPP_BANK), keyed by supplier + bank id. ──
            ["supplierbank"] = new MasterDef
            {
                EntityType = typeof(OmSuppBank),
                KeyProps = new[] { nameof(OmSuppBank.SbSuppCode), nameof(OmSuppBank.SbBnkId) },
                DisplayProp = nameof(OmSuppBank.SbBnkId),
                Fields = new[]
                {
                    new MasterField(nameof(OmSuppBank.SbSuppCode), editable: false),
                    new MasterField(nameof(OmSuppBank.SbBnkId), editable: false),
                    new MasterField(nameof(OmSuppBank.SbBranch)),
                    new MasterField(nameof(OmSuppBank.SbAcntNo)),
                    new MasterField(nameof(OmSuppBank.SbFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmSuppBank.SbFrzFlag),
                CreatedByProp = nameof(OmSuppBank.SbCrUid),
                CreatedAtProp = nameof(OmSuppBank.SbCrDt),
                UpdatedByProp = nameof(OmSuppBank.SbUpdUid),
                UpdatedAtProp = nameof(OmSuppBank.SbUpdDt),
            },

            // ── Supplier → payment terms (OM_SUPP_TERM), keyed by supplier + term. ──
            ["supplierterm"] = new MasterDef
            {
                EntityType = typeof(OmSuppTerm),
                KeyProps = new[] { nameof(OmSuppTerm.StSuppCode), nameof(OmSuppTerm.StTermCode) },
                DisplayProp = nameof(OmSuppTerm.StTermCode),
                Fields = new[]
                {
                    new MasterField(nameof(OmSuppTerm.StSuppCode), editable: false),
                    new MasterField(nameof(OmSuppTerm.StTermCode), editable: false, lookupMaster: "term"),
                    new MasterField(nameof(OmSuppTerm.StFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmSuppTerm.StFrzFlag),
                CreatedByProp = nameof(OmSuppTerm.StCrUid),
                CreatedAtProp = nameof(OmSuppTerm.StCrDt),
                UpdatedByProp = nameof(OmSuppTerm.StUpdUid),
                UpdatedAtProp = nameof(OmSuppTerm.StUpdDt),
            },

            // ── Item group (OM_ITEM_GROUP) with sub-group and division children. ──
            ["itemgroup"] = new MasterDef
            {
                EntityType = typeof(OmItemGroup),
                KeyProps = new[] { nameof(OmItemGroup.IgCode) },
                DisplayProp = nameof(OmItemGroup.IgName),
                Fields = new[]
                {
                    new MasterField(nameof(OmItemGroup.IgCode), editable: false),
                    new MasterField(nameof(OmItemGroup.IgName)),
                    new MasterField(nameof(OmItemGroup.IgShortName), defaultFromProp: nameof(OmItemGroup.IgName)),
                    new MasterField(nameof(OmItemGroup.IgCompCode)),
                    new MasterField(nameof(OmItemGroup.IgDivnCode), lookupMaster: "division"),
                    new MasterField(nameof(OmItemGroup.IgFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmItemGroup.IgFrzFlag),
                CreatedByProp = nameof(OmItemGroup.IgCrUid),
                CreatedAtProp = nameof(OmItemGroup.IgCrDt),
                UpdatedByProp = nameof(OmItemGroup.IgUpdUid),
                UpdatedAtProp = nameof(OmItemGroup.IgUpdDt),
            },

            // ── Item group → sub-group (OM_ITEM_SUB_GROUP), keyed by group + code. ──
            ["itemsubgroup"] = new MasterDef
            {
                EntityType = typeof(OmItemSubGroup),
                KeyProps = new[] { nameof(OmItemSubGroup.IsgIgCode), nameof(OmItemSubGroup.IsgCode) },
                DisplayProp = nameof(OmItemSubGroup.IsgName),
                Fields = new[]
                {
                    new MasterField(nameof(OmItemSubGroup.IsgIgCode), editable: false),
                    new MasterField(nameof(OmItemSubGroup.IsgCode), editable: false),
                    new MasterField(nameof(OmItemSubGroup.IsgName)),
                    new MasterField(nameof(OmItemSubGroup.IsgShortName)),
                    new MasterField(nameof(OmItemSubGroup.IsgFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmItemSubGroup.IsgFrzFlag),
                CreatedByProp = nameof(OmItemSubGroup.IsgCrUid),
                CreatedAtProp = nameof(OmItemSubGroup.IsgCrDt),
                UpdatedByProp = nameof(OmItemSubGroup.IsgUpdUid),
                UpdatedAtProp = nameof(OmItemSubGroup.IsgUpdDt),
            },

            // ── Item group → company/division map (OM_ITEM_GROUP_DIVISION). ──
            ["itemgroupdivision"] = new MasterDef
            {
                EntityType = typeof(OmItemGroupDivision),
                KeyProps = new[]
                {
                    nameof(OmItemGroupDivision.IgdCode),
                    nameof(OmItemGroupDivision.IgdCompCode),
                    nameof(OmItemGroupDivision.IgdDivnCode),
                },
                DisplayProp = nameof(OmItemGroupDivision.IgdDivnCode),
                Fields = new[]
                {
                    new MasterField(nameof(OmItemGroupDivision.IgdCode), editable: false),
                    new MasterField(nameof(OmItemGroupDivision.IgdCompCode), editable: false, lookupMaster: "company"),
                    new MasterField(nameof(OmItemGroupDivision.IgdDivnCode), editable: false, lookupMaster: "division"),
                    new MasterField(nameof(OmItemGroupDivision.IgdDftFlag), isYnFlag: true),
                    new MasterField(nameof(OmItemGroupDivision.IgdFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmItemGroupDivision.IgdFrzFlag),
                CreatedByProp = nameof(OmItemGroupDivision.IgdCrUid),
                CreatedAtProp = nameof(OmItemGroupDivision.IgdCrDt),
                UpdatedByProp = nameof(OmItemGroupDivision.IgdUpdUid),
                UpdatedAtProp = nameof(OmItemGroupDivision.IgdUpdDt),
            },

            // ── Item type (OM_ITEM_TYPE) with sub-type child. Update audit = IT_MOD_*. ──
            ["itemtype"] = new MasterDef
            {
                EntityType = typeof(OmItemType),
                KeyProps = new[] { nameof(OmItemType.ItCode) },
                DisplayProp = nameof(OmItemType.ItName),
                Fields = new[]
                {
                    new MasterField(nameof(OmItemType.ItCode), editable: false),
                    new MasterField(nameof(OmItemType.ItName)),
                    new MasterField(nameof(OmItemType.ItShortName)),
                    new MasterField(nameof(OmItemType.ItFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmItemType.ItFrzFlag),
                CreatedByProp = nameof(OmItemType.ItCrUid),
                CreatedAtProp = nameof(OmItemType.ItCrDt),
                UpdatedByProp = nameof(OmItemType.ItModUid),
                UpdatedAtProp = nameof(OmItemType.ItModDt),
            },

            // ── Item type → sub-type (OM_ITEM_SUB_TYPE), keyed by type + code. ──
            ["itemsubtype"] = new MasterDef
            {
                EntityType = typeof(OmItemSubType),
                KeyProps = new[] { nameof(OmItemSubType.IstItCode), nameof(OmItemSubType.IstCode) },
                DisplayProp = nameof(OmItemSubType.IstName),
                Fields = new[]
                {
                    new MasterField(nameof(OmItemSubType.IstItCode), editable: false),
                    new MasterField(nameof(OmItemSubType.IstCode), editable: false),
                    new MasterField(nameof(OmItemSubType.IstName)),
                    new MasterField(nameof(OmItemSubType.IstShortName)),
                    new MasterField(nameof(OmItemSubType.IstFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmItemSubType.IstFrzFlag),
                CreatedByProp = nameof(OmItemSubType.IstCrUid),
                CreatedAtProp = nameof(OmItemSubType.IstCrDt),
                UpdatedByProp = nameof(OmItemSubType.IstModUid),
                UpdatedAtProp = nameof(OmItemSubType.IstModDt),
            },

            // ── Unit of measure (OM_UOM). Update audit uses UOM_MOD_*. ──
            ["uom"] = new MasterDef
            {
                EntityType = typeof(OmUom),
                KeyProps = new[] { nameof(OmUom.UomCode) },
                DisplayProp = nameof(OmUom.UomName),
                Fields = new[]
                {
                    new MasterField(nameof(OmUom.UomCode), editable: false),
                    new MasterField(nameof(OmUom.UomName)),
                    new MasterField(nameof(OmUom.UomShortName)),
                    new MasterField(nameof(OmUom.UomFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmUom.UomFrzFlag),
                CreatedByProp = nameof(OmUom.UomCrUid),
                CreatedAtProp = nameof(OmUom.UomCrDt),
                UpdatedByProp = nameof(OmUom.UomModUid),
                UpdatedAtProp = nameof(OmUom.UomModDt),
            },

            // ── Item (OM_ITEM) — the item master. Child grids (UOM/Barcode/Suppliers)
            //    are added separately. ITEM_MULTI_FLAG is NOT NULL and defaults to 'N'
            //    on the entity, so it needs no field. ──
            ["item"] = new MasterDef
            {
                EntityType = typeof(OmItem),
                KeyProps = new[] { nameof(OmItem.ItemCode) },
                DisplayProp = nameof(OmItem.ItemName),
                // The list grid only shows these — don't ship all 40+ columns for 700 rows.
                ListProps = new[]
                {
                    nameof(OmItem.ItemCode), nameof(OmItem.ItemName),
                    nameof(OmItem.ItemIgCode), nameof(OmItem.ItemUomCode),
                },
                Fields = new[]
                {
                    new MasterField(nameof(OmItem.ItemCode), editable: false),
                    new MasterField(nameof(OmItem.ItemName)),
                    new MasterField(nameof(OmItem.ItemShortName)),
                    new MasterField(nameof(OmItem.ItemBrand)),
                    new MasterField(nameof(OmItem.ItemIgCode), lookupMaster: "itemgroup"),
                    new MasterField(nameof(OmItem.ItemIsgCode)),
                    new MasterField(nameof(OmItem.ItemItCode), lookupMaster: "itemtype"),
                    new MasterField(nameof(OmItem.ItemIstCode)),
                    new MasterField(nameof(OmItem.ItemUomCode), lookupMaster: "uom"),
                    new MasterField(nameof(OmItem.ItemCategory), defaultValue: "0"),
                    new MasterField(nameof(OmItem.ItemAbc)),
                    new MasterField(nameof(OmItem.ItemVed)),
                    new MasterField(nameof(OmItem.ItemMakeCode)),
                    new MasterField(nameof(OmItem.ItemEqmtCode)),
                    new MasterField(nameof(OmItem.ItemSeqmtCode)),
                    new MasterField(nameof(OmItem.ItemCompCode)),
                    new MasterField(nameof(OmItem.ItemLongName1)),
                    new MasterField(nameof(OmItem.ItemLongName2)),
                    new MasterField(nameof(OmItem.ItemDesc)),
                    new MasterField(nameof(OmItem.ItemArabic)),
                    new MasterField(nameof(OmItem.ItemShelfMth), isNumeric: true),
                    new MasterField(nameof(OmItem.ItemMinStk), isNumeric: true),
                    new MasterField(nameof(OmItem.ItemMaxStk), isNumeric: true),
                    new MasterField(nameof(OmItem.ItemRordLvl), isNumeric: true),
                    new MasterField(nameof(OmItem.ItemRordQty), isNumeric: true),
                    new MasterField(nameof(OmItem.ItemLeadTime), isNumeric: true),
                    new MasterField(nameof(OmItem.ItemGrossWt), isNumeric: true),
                    new MasterField(nameof(OmItem.ItemNetWt), isNumeric: true),
                    new MasterField(nameof(OmItem.ItemVol), isNumeric: true),
                    new MasterField(nameof(OmItem.ItemPurPrice), isNumeric: true),
                    new MasterField(nameof(OmItem.ItemMrktngCost), isNumeric: true),
                    new MasterField(nameof(OmItem.ItemVatPerc), isNumeric: true),
                    new MasterField(nameof(OmItem.ItemVatVal), isNumeric: true),
                    new MasterField(nameof(OmItem.ItemBatchYn), isYnFlag: true),
                    new MasterField(nameof(OmItem.ItemSnoYn), isYnFlag: true),
                    new MasterField(nameof(OmItem.ItemSupersededYn), isYnFlag: true),
                    new MasterField(nameof(OmItem.ItemExpiryYn), isYnFlag: true),
                    new MasterField(nameof(OmItem.ItemExpDate), isDate: true),
                    new MasterField(nameof(OmItem.ItemFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmItem.ItemFrzFlag),
                CreatedByProp = nameof(OmItem.ItemCrUid),
                CreatedAtProp = nameof(OmItem.ItemCrDt),
                UpdatedByProp = nameof(OmItem.ItemUpdUid),
                UpdatedAtProp = nameof(OmItem.ItemUpdDt),
            },

            // ── Item → UOM (OM_ITEM_UOM), keyed by item + uom. ──
            ["itemuom"] = new MasterDef
            {
                EntityType = typeof(OmItemUom),
                KeyProps = new[] { nameof(OmItemUom.IuItemCode), nameof(OmItemUom.IuUomCode) },
                DisplayProp = nameof(OmItemUom.IuUomCode),
                Fields = new[]
                {
                    new MasterField(nameof(OmItemUom.IuItemCode), editable: false),
                    new MasterField(nameof(OmItemUom.IuUomCode), editable: false, lookupMaster: "uom"),
                    new MasterField(nameof(OmItemUom.IuUnits), isNumeric: true),
                    new MasterField(nameof(OmItemUom.IuMaxLoose), isNumeric: true),
                    new MasterField(nameof(OmItemUom.IuWeight), isNumeric: true),
                    new MasterField(nameof(OmItemUom.IuNetWt), isNumeric: true),
                    new MasterField(nameof(OmItemUom.IuGrossWt), isNumeric: true),
                    new MasterField(nameof(OmItemUom.IuCbm), isNumeric: true),
                    new MasterField(nameof(OmItemUom.IuFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmItemUom.IuFrzFlag),
                CreatedByProp = nameof(OmItemUom.IuCrUid),
                CreatedAtProp = nameof(OmItemUom.IuCrDt),
                UpdatedByProp = nameof(OmItemUom.IuUpdUid),
                UpdatedAtProp = nameof(OmItemUom.IuUpdDt),
            },

            // ── Item → UOM barcodes (OM_ITEM_UOM_BARCODE). IUB_SYS_ID is a generated
            //    surrogate key (MAX+1). ──
            ["itemuombarcode"] = new MasterDef
            {
                EntityType = typeof(OmItemUomBarcode),
                KeyProps = new[] { nameof(OmItemUomBarcode.IubSysId) },
                GeneratedKeyProp = nameof(OmItemUomBarcode.IubSysId),
                DisplayProp = nameof(OmItemUomBarcode.IubBarCode),
                Fields = new[]
                {
                    new MasterField(nameof(OmItemUomBarcode.IubSysId), editable: false, isNumeric: true),
                    // Not a key here (IUB_SYS_ID is) but NOT NULL, so it must be settable
                    // from the body — the panel supplies the parent item code.
                    new MasterField(nameof(OmItemUomBarcode.IubItemCode)),
                    new MasterField(nameof(OmItemUomBarcode.IubUomCode), lookupMaster: "uom"),
                    new MasterField(nameof(OmItemUomBarcode.IubBarCode)),
                },
                CreatedByProp = nameof(OmItemUomBarcode.IubCrUid),
                CreatedAtProp = nameof(OmItemUomBarcode.IubCrDt),
                UpdatedByProp = nameof(OmItemUomBarcode.IubUpdUid),
                UpdatedAtProp = nameof(OmItemUomBarcode.IubUpdDt),
            },

            // ── Item → suppliers (OM_SUPP_ITEM), 5-part key incl. company + uom + eff date. ──
            ["supplieritem"] = new MasterDef
            {
                EntityType = typeof(OmSuppItem),
                KeyProps = new[]
                {
                    nameof(OmSuppItem.SiSuppCode), nameof(OmSuppItem.SiItemCode),
                    nameof(OmSuppItem.SiCompCode), nameof(OmSuppItem.SiUomCode),
                    nameof(OmSuppItem.SiEffFrmDt),
                },
                DisplayProp = nameof(OmSuppItem.SiSuppCode),
                Fields = new[]
                {
                    new MasterField(nameof(OmSuppItem.SiSuppCode), editable: false, lookupMaster: "supplier"),
                    new MasterField(nameof(OmSuppItem.SiItemCode), editable: false),
                    new MasterField(nameof(OmSuppItem.SiCompCode), editable: false, lookupMaster: "company"),
                    new MasterField(nameof(OmSuppItem.SiUomCode), editable: false, lookupMaster: "uom"),
                    new MasterField(nameof(OmSuppItem.SiEffFrmDt), editable: false, isDate: true),
                    new MasterField(nameof(OmSuppItem.SiEffToDt), isDate: true),
                    new MasterField(nameof(OmSuppItem.SiRate), isNumeric: true),
                    new MasterField(nameof(OmSuppItem.SiPerc), isNumeric: true),
                    new MasterField(nameof(OmSuppItem.SiSuppItemCode)),
                    new MasterField(nameof(OmSuppItem.SiBarCode)),
                    new MasterField(nameof(OmSuppItem.SiFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmSuppItem.SiFrzFlag),
                CreatedByProp = nameof(OmSuppItem.SiCrUid),
                CreatedAtProp = nameof(OmSuppItem.SiCrDt),
                UpdatedByProp = nameof(OmSuppItem.SiUpdUid),
                UpdatedAtProp = nameof(OmSuppItem.SiUpdDt),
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

            // ── Customer pay type (OM_CUST_PAY_TYPE) — small lookup master used for
            //    the required "Payment Type" dropdown on the customer form. ──
            ["custpaytype"] = new MasterDef
            {
                EntityType = typeof(OmCustPayType),
                KeyProps = new[] { nameof(OmCustPayType.PayTypeCode) },
                DisplayProp = nameof(OmCustPayType.PayTypeName),
                Fields = new[]
                {
                    new MasterField(nameof(OmCustPayType.PayTypeCode), editable: false),
                    new MasterField(nameof(OmCustPayType.PayTypeName)),
                    new MasterField(nameof(OmCustPayType.PayTypeDescription)),
                    new MasterField(nameof(OmCustPayType.PayTypeFrzFlg), isYnFlag: true),
                },
                FreezeProp = nameof(OmCustPayType.PayTypeFrzFlg),
                CreatedByProp = nameof(OmCustPayType.PayTypeCrUid),
                CreatedAtProp = nameof(OmCustPayType.PayTypeCrDt),
                UpdatedByProp = nameof(OmCustPayType.PayTypeUpdUid),
                UpdatedAtProp = nameof(OmCustPayType.PayTypeUpdDt),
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

            // ── Customer → payment-term rows (OM_CUST_PAYMENT_TERM). Grid on the
            //    customer master's Payment Details tab — one row per
            //    (customer, company, division) pointing at a term / pay-type. ──
            ["custpaymentterm"] = new MasterDef
            {
                EntityType = typeof(OmCustPaymentTerm),
                KeyProps = new[] { nameof(OmCustPaymentTerm.CptSysId) },
                GeneratedKeyProp = nameof(OmCustPaymentTerm.CptSysId),
                DisplayProp = nameof(OmCustPaymentTerm.CptTermCode),
                Fields = new[]
                {
                    new MasterField(nameof(OmCustPaymentTerm.CptSysId), editable: false, isNumeric: true),
                    new MasterField(nameof(OmCustPaymentTerm.CptCustCode)),
                    new MasterField(nameof(OmCustPaymentTerm.CptCompCode), lookupMaster: "company"),
                    new MasterField(nameof(OmCustPaymentTerm.CptDivnCode)),
                    new MasterField(nameof(OmCustPaymentTerm.CptTermCode), lookupMaster: "term"),
                    new MasterField(nameof(OmCustPaymentTerm.CptFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmCustPaymentTerm.CptFrzFlag),
                CreatedByProp = nameof(OmCustPaymentTerm.CptCrUid),
                CreatedAtProp = nameof(OmCustPaymentTerm.CptCrDt),
                UpdatedByProp = nameof(OmCustPaymentTerm.CptUpdUid),
                UpdatedAtProp = nameof(OmCustPaymentTerm.CptUpdDt),
            },

            // ── Price list (OM_PRICE_LIST) — lookup master used from the customer
            //    Pricelist tab. Read-only via the generic master flow here — the
            //    composite key (comp + cust-pl-num + code) makes bespoke UI a
            //    dedicated screen concern, but the list endpoint is enough for
            //    the dropdown. ──
            ["pricelist"] = new MasterDef
            {
                EntityType = typeof(OmPriceList),
                KeyProps = new[] { nameof(OmPriceList.PlCompCode), nameof(OmPriceList.PlCode) },
                DisplayProp = nameof(OmPriceList.PlName),
                Fields = new[]
                {
                    new MasterField(nameof(OmPriceList.PlCompCode), editable: false),
                    new MasterField(nameof(OmPriceList.PlCode), editable: false),
                    new MasterField(nameof(OmPriceList.PlCustPlNum), isNumeric: true),
                    new MasterField(nameof(OmPriceList.PlName)),
                    new MasterField(nameof(OmPriceList.PlShortName)),
                    new MasterField(nameof(OmPriceList.PlCurrCode), lookupMaster: "currency"),
                    new MasterField(nameof(OmPriceList.PlFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmPriceList.PlFrzFlag),
                CreatedByProp = nameof(OmPriceList.PlCrUid),
                CreatedAtProp = nameof(OmPriceList.PlCrDt),
                UpdatedByProp = nameof(OmPriceList.PlUpdUid),
                UpdatedAtProp = nameof(OmPriceList.PlUpdDt),
            },

            // ── Customer × company → price-list attachment (OM_CUST_COMP_PRICE_LIST).
            //    Grid on the customer master's Pricelist tab. CCPR_SYS_ID is a
            //    server-generated MAX+1 surrogate key. ──
            ["custcomppricelist"] = new MasterDef
            {
                EntityType = typeof(OmCustCompPriceList),
                KeyProps = new[] { nameof(OmCustCompPriceList.CcprSysId) },
                GeneratedKeyProp = nameof(OmCustCompPriceList.CcprSysId),
                DisplayProp = nameof(OmCustCompPriceList.CcprPlCode),
                Fields = new[]
                {
                    new MasterField(nameof(OmCustCompPriceList.CcprSysId), editable: false, isNumeric: true),
                    new MasterField(nameof(OmCustCompPriceList.CcprCustCode)),
                    new MasterField(nameof(OmCustCompPriceList.CcprCompCode), lookupMaster: "company"),
                    new MasterField(nameof(OmCustCompPriceList.CcprPlCode)),
                    new MasterField(nameof(OmCustCompPriceList.CcprFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(OmCustCompPriceList.CcprFrzFlag),
                CreatedByProp = nameof(OmCustCompPriceList.CcprCrUid),
                CreatedAtProp = nameof(OmCustCompPriceList.CcprCrDt),
                UpdatedByProp = nameof(OmCustCompPriceList.CcprUpdUid),
                UpdatedAtProp = nameof(OmCustCompPriceList.CcprUpdDt),
            },

            // ── Customer → allowed currencies (FM_SUB_CURR).
            //    Keyed by SCURR_SYS_ID (server-generated MAX+1). SCURR_SUB_ACNT_CODE
            //    receives the customer code (the sub-account mirrors it). ──
            ["custsubcurr"] = new MasterDef
            {
                EntityType = typeof(FmSubCurr),
                KeyProps = new[] { nameof(FmSubCurr.ScurrSysId) },
                GeneratedKeyProp = nameof(FmSubCurr.ScurrSysId),
                DisplayProp = nameof(FmSubCurr.ScurrCurrCode),
                Fields = new[]
                {
                    new MasterField(nameof(FmSubCurr.ScurrSysId), editable: false, isNumeric: true),
                    new MasterField(nameof(FmSubCurr.ScurrSubAcntCode)),
                    new MasterField(nameof(FmSubCurr.ScurrCurrCode), lookupMaster: "currency"),
                    new MasterField(nameof(FmSubCurr.ScurrFrzFlag), isYnFlag: true),
                },
                FreezeProp = nameof(FmSubCurr.ScurrFrzFlag),
                CreatedByProp = nameof(FmSubCurr.ScurrCrUid),
                CreatedAtProp = nameof(FmSubCurr.ScurrCrDt),
                UpdatedByProp = nameof(FmSubCurr.ScurrUpdUid),
                UpdatedAtProp = nameof(FmSubCurr.ScurrUpdDt),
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
