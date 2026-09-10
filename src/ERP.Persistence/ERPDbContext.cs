using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using MediatR;
using Microsoft.Extensions.Configuration;
using ERP.SharedKernel;
using ERP.Domain.Entities;
using ERP.Identity;
using ERP.Application.Common.Interfaces;
using ERP.Application.Common.Events;

namespace ERP.Persistence;

/// <summary>
/// Database context for the ERP platform. 
/// Integrates ASP.NET Identity with standard business entities under the ERPTIDS schema.
/// </summary>
public class ERPDbContext : IdentityDbContext<ApplicationUser, IdentityRole<Guid>, Guid>, IApplicationDbContext
{
    private readonly ICurrentUserService _currentUserService;
    private readonly IPublisher _publisher;
    private readonly IConfiguration _configuration;

    public DbSet<Company> Companies => Set<Company>();
    public DbSet<Branch> Branches => Set<Branch>();
    public DbSet<AdmUser> AdmUsers => Set<AdmUser>();
    public DbSet<AdmClient> AdmClients => Set<AdmClient>();
    public DbSet<FmCompany> FmCompanies => Set<FmCompany>();
    public DbSet<FmCurrency> FmCurrencies => Set<FmCurrency>();
    public DbSet<OmCountry> OmCountries => Set<OmCountry>();
    public DbSet<OmCity> OmCities => Set<OmCity>();
    public DbSet<OmArea> OmAreas => Set<OmArea>();
    // Read-only lookup sets (keyless) — replace the hand-written Dapper SQL.
    public DbSet<FmCompAcntYear> FmCompAcntYears => Set<FmCompAcntYear>();
    public DbSet<FmSubCurr> FmSubCurrs => Set<FmSubCurr>();
    public DbSet<OmTxnDocRange> OmTxnDocRanges => Set<OmTxnDocRange>();
    public DbSet<OmCompParameter> OmCompParameters => Set<OmCompParameter>();
    public DbSet<OmTxnHardlink> OmTxnHardlinks => Set<OmTxnHardlink>();
    public DbSet<OmTxnType> OmTxnTypes => Set<OmTxnType>();
    public DbSet<OmTxnLink> OmTxnLinks => Set<OmTxnLink>();
    public DbSet<OmTxn> OmTxns => Set<OmTxn>();
    public DbSet<FmTransType> FmTransTypes => Set<FmTransType>();
    public DbSet<FmTransaction> FmTransactions => Set<FmTransaction>();
    public DbSet<OmItem> OmItems => Set<OmItem>();
    public DbSet<OmItemUomBarcode> OmItemUomBarcodes => Set<OmItemUomBarcode>();
    public DbSet<OsLocnCurrStk> OsLocnCurrStks => Set<OsLocnCurrStk>();
    public DbSet<OmExpense> OmExpenses => Set<OmExpense>();
    public DbSet<FmMainAccount> FmMainAccounts => Set<FmMainAccount>();
    public DbSet<FmSubAccount> FmSubAccounts => Set<FmSubAccount>();
    public DbSet<FmMainSub> FmMainSubs => Set<FmMainSub>();
    public DbSet<OmReason> OmReasons => Set<OmReason>();
    public DbSet<OmCustGroupType> OmCustGroupTypes => Set<OmCustGroupType>();
    public DbSet<OmSuppCategory> OmSuppCategories => Set<OmSuppCategory>();
    public DbSet<OmSupplier> OmSuppliers => Set<OmSupplier>();
    public DbSet<OmSuppBank> OmSuppBanks => Set<OmSuppBank>();
    public DbSet<OmSuppTerm> OmSuppTerms => Set<OmSuppTerm>();
    public DbSet<OmItemGroup> OmItemGroups => Set<OmItemGroup>();
    public DbSet<OmItemSubGroup> OmItemSubGroups => Set<OmItemSubGroup>();
    public DbSet<OmItemGroupDivision> OmItemGroupDivisions => Set<OmItemGroupDivision>();
    public DbSet<OmItemType> OmItemTypes => Set<OmItemType>();
    public DbSet<OmItemSubType> OmItemSubTypes => Set<OmItemSubType>();
    public DbSet<OmUom> OmUoms => Set<OmUom>();
    public DbSet<OmItemUom> OmItemUoms => Set<OmItemUom>();
    public DbSet<OmSuppItem> OmSuppItems => Set<OmSuppItem>();
    public DbSet<OmCustGroup> OmCustGroups => Set<OmCustGroup>();
    public DbSet<OmCustomer> OmCustomers => Set<OmCustomer>();
    public DbSet<OmCustCompDivn> OmCustCompDivns => Set<OmCustCompDivn>();
    public DbSet<OmCustComp> OmCustComps => Set<OmCustComp>();
    public DbSet<OmCustCreditDiv> OmCustCreditDivs => Set<OmCustCreditDiv>();
    public DbSet<FmExchangeRate> FmExchangeRates => Set<FmExchangeRate>();
    public DbSet<OsStkLedger> OsStkLedgers => Set<OsStkLedger>();
    public DbSet<OmCustPayType> OmCustPayTypes => Set<OmCustPayType>();
    public DbSet<OmCustPaymentTerm> OmCustPaymentTerms => Set<OmCustPaymentTerm>();
    public DbSet<OmCustCompPriceList> OmCustCompPriceLists => Set<OmCustCompPriceList>();
    public DbSet<OmPriceList> OmPriceLists => Set<OmPriceList>();
    public DbSet<OtSoHead> OtSoHeads => Set<OtSoHead>();
    public DbSet<OtSoItem> OtSoItems => Set<OtSoItem>();
    public DbSet<OtInvoiceHead> OtInvoiceHeads => Set<OtInvoiceHead>();
    public DbSet<OtInvoiceItem> OtInvoiceItems => Set<OtInvoiceItem>();
    public DbSet<OtInvoiceTax> OtInvoiceTaxes => Set<OtInvoiceTax>();
    public DbSet<OtCustSaleRetHead> OtCustSaleRetHeads => Set<OtCustSaleRetHead>();
    public DbSet<OtCustSaleRetItem> OtCustSaleRetItems => Set<OtCustSaleRetItem>();
    public DbSet<OtCustSaleRetTax> OtCustSaleRetTaxes => Set<OtCustSaleRetTax>();
    public DbSet<OtGrHead> OtGrHeads => Set<OtGrHead>();
    public DbSet<OtGrItem> OtGrItems => Set<OtGrItem>();
    public DbSet<OtGrTax> OtGrTaxes => Set<OtGrTax>();
    public DbSet<OtGrExp> OtGrExps => Set<OtGrExp>();
    public DbSet<OmTerm> OmTerms => Set<OmTerm>();
    public DbSet<OmSalesman> OmSalesmen => Set<OmSalesman>();
    public DbSet<OmSalesmanComp> OmSalesmanComps => Set<OmSalesmanComp>();
    public DbSet<OmSalesmanCompDivn> OmSalesmanCompDivns => Set<OmSalesmanCompDivn>();
    public DbSet<FmDivision> FmDivisions => Set<FmDivision>();
    public DbSet<OmTxnDivision> OmTxnDivisions => Set<OmTxnDivision>();
    public DbSet<FmDepartment> FmDepartments => Set<FmDepartment>();
    public DbSet<OmLocation> OmLocations => Set<OmLocation>();
    public DbSet<AdmGroup> AdmGroups => Set<AdmGroup>();
    public DbSet<AdmMenu> AdmMenus => Set<AdmMenu>();
    public DbSet<AdmClientMenu> AdmClientMenus => Set<AdmClientMenu>();
    public DbSet<AdmCompanyMenu> AdmCompanyMenus => Set<AdmCompanyMenu>();
    public DbSet<AdmGroupMenu> AdmGroupMenus => Set<AdmGroupMenu>();
    public DbSet<AdmGroupMenuComp> AdmGroupMenuComps => Set<AdmGroupMenuComp>();
    public DbSet<AdmUserMenu> AdmUserMenus => Set<AdmUserMenu>();
    public DbSet<AdmUserFavMenu> AdmUserFavMenus => Set<AdmUserFavMenu>();
    public DbSet<AdmUserCredential> AdmUserCredentials => Set<AdmUserCredential>();
    public DbSet<AdmUserComp> AdmUserComps => Set<AdmUserComp>();
    public DbSet<AdmUserCompDivision> AdmUserCompDivisions => Set<AdmUserCompDivision>();
    public DbSet<AdmUserLocation> AdmUserLocations => Set<AdmUserLocation>();

    public ERPDbContext(
        DbContextOptions<ERPDbContext> options,
        ICurrentUserService currentUserService,
        IPublisher publisher,
        IConfiguration configuration) : base(options)
    {
        _currentUserService = currentUserService;
        _publisher = publisher;
        _configuration = configuration;
    }

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        // Configure default schema for Oracle isolation
        builder.HasDefaultSchema("ERPTIDS");

        // Rename Identity tables to fit enterprise standards
        builder.Entity<ApplicationUser>(entity =>
        {
            entity.ToTable("IDENTITY_USERS");
            entity.Property(e => e.FirstName).HasMaxLength(100);
            entity.Property(e => e.LastName).HasMaxLength(100);

            // Row-level Security / Multi-tenancy filter
            entity.HasQueryFilter(e => !e.IsDeleted && 
                (_currentUserService.CompanyId == null || e.CompanyId == _currentUserService.CompanyId));
        });

        builder.Entity<IdentityRole<Guid>>(entity => entity.ToTable("IDENTITY_ROLES"));
        builder.Entity<IdentityUserRole<Guid>>(entity => entity.ToTable("IDENTITY_USER_ROLES"));
        builder.Entity<IdentityUserClaim<Guid>>(entity => entity.ToTable("IDENTITY_USER_CLAIMS"));
        builder.Entity<IdentityUserLogin<Guid>>(entity => entity.ToTable("IDENTITY_USER_LOGINS"));
        builder.Entity<IdentityRoleClaim<Guid>>(entity => entity.ToTable("IDENTITY_ROLE_CLAIMS"));
        builder.Entity<IdentityUserToken<Guid>>(entity => entity.ToTable("IDENTITY_USER_TOKENS"));

        // Company configuration
        builder.Entity<Company>(entity =>
        {
            entity.ToTable("COMPANIES");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Name).IsRequired().HasMaxLength(200);
            entity.Property(e => e.RegistrationNumber).IsRequired().HasMaxLength(100);
            entity.Property(e => e.TaxId).IsRequired().HasMaxLength(100);
            entity.Property(e => e.Address).HasMaxLength(500);
            entity.Property(e => e.Phone).HasMaxLength(50);
            entity.Property(e => e.Email).HasMaxLength(100);
            entity.Property(e => e.Currency).IsRequired().HasMaxLength(10);
            entity.Property(e => e.RowVersion).IsConcurrencyToken();

            // Soft delete query filter (Company is the Tenant Root, so no CompanyId filter)
            entity.HasQueryFilter(e => !e.IsDeleted);
        });

        // Branch configuration
        builder.Entity<Branch>(entity =>
        {
            entity.ToTable("BRANCHES");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Name).IsRequired().HasMaxLength(200);
            entity.Property(e => e.Code).IsRequired().HasMaxLength(50);
            entity.Property(e => e.Address).HasMaxLength(500);
            entity.Property(e => e.Phone).HasMaxLength(50);
            entity.Property(e => e.Email).HasMaxLength(100);
            entity.Property(e => e.RowVersion).IsConcurrencyToken();

            // Multi-tenancy filter + Soft delete filter
            entity.HasQueryFilter(e => !e.IsDeleted && 
                (_currentUserService.CompanyId == null || e.CompanyId == _currentUserService.CompanyId));

            entity.HasOne(e => e.Company)
                .WithMany(c => c.Branches)
                .HasForeignKey(e => e.CompanyId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // AdmUser configuration (Legacy ERPTIDS.ADM_USER mapping)
        builder.Entity<AdmUser>(entity =>
        {
            entity.ToTable("ADM_USER");
            entity.HasKey(e => e.UserId);
            
            entity.Property(e => e.UserId).HasColumnName("USER_ID").HasMaxLength(50).IsRequired(); // Increased size as requested
            entity.Property(e => e.UserPwd).HasColumnName("USER_PWD").HasMaxLength(50).IsRequired();
            entity.Property(e => e.UserGroupId).HasColumnName("USER_GROUP_ID").HasMaxLength(5).IsRequired();
            entity.Property(e => e.UserDesc).HasColumnName("USER_DESC").HasMaxLength(30).IsRequired();
            entity.Property(e => e.UserStartMenuId).HasColumnName("USER_START_MENU_ID").HasMaxLength(10);
            entity.Property(e => e.UserSession).HasColumnName("USER_SESSION").HasDefaultValue(0);
            entity.Property(e => e.UserAskPasswdFlag).HasColumnName("USER_ASK_PASSWD_FLAG").HasMaxLength(1);
            entity.Property(e => e.UserChangePwdFlag).HasColumnName("USER_CHANGE_PWD_FLAG").HasMaxLength(1).HasDefaultValue("N").IsRequired();
            entity.Property(e => e.UserTelNo).HasColumnName("USER_TEL_NO").HasMaxLength(15);
            entity.Property(e => e.UserTelExtn).HasColumnName("USER_TEL_EXTN").HasMaxLength(5);
            entity.Property(e => e.UserFaxNo).HasColumnName("USER_FAX_NO").HasMaxLength(15);
            entity.Property(e => e.UserFrzFlag).HasColumnName("USER_FRZ_FLAG").HasMaxLength(1).HasDefaultValue("N").IsRequired();
            entity.Property(e => e.UserCrUid).HasColumnName("USER_CR_UID").HasMaxLength(10);
            entity.Property(e => e.UserCrDt).HasColumnName("USER_CR_DT").HasDefaultValueSql("SYSDATE");
            entity.Property(e => e.UserUpdUid).HasColumnName("USER_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.UserUpdDt).HasColumnName("USER_UPD_DT");
            entity.Property(e => e.UserRptSession).HasColumnName("USER_RPT_SESSION").HasDefaultValue(0);
            entity.Property(e => e.UserEmailId).HasColumnName("USER_EMAILID").HasMaxLength(50);
            entity.Property(e => e.UserLastPwdChgDt).HasColumnName("USER_LAST_PWD_CHG_DT");
            entity.Property(e => e.UserEmpCode).HasColumnName("USER_EMP_CODE").HasMaxLength(6);
            entity.Property(e => e.UserEmpSysId).HasColumnName("USER_EMP_SYS_ID").HasDefaultValue(0L);
            entity.Property(e => e.UserTheme).HasColumnName("USER_THEME").HasMaxLength(30);
            entity.Property(e => e.UserAlsLangId).HasColumnName("USER_ALS_LANG_ID").HasMaxLength(3).HasDefaultValue("en");
            entity.Property(e => e.UserSysId).HasColumnName("USER_SYS_ID");
            entity.Property(e => e.UserPin).HasColumnName("USER_PIN").HasMaxLength(10);
            entity.Property(e => e.UserPriceList).HasColumnName("USER_PRICE_LIST").HasMaxLength(6);
            entity.Property(e => e.UserPosAdm).HasColumnName("USER_POS_ADM").HasMaxLength(1).HasDefaultValue("N");
            entity.Property(e => e.UserRowVer).HasColumnName("USER_ROW_VER");
            entity.Property(e => e.UserPwdWeb).HasColumnName("USER_PWD_WEB").HasMaxLength(1000);
            entity.Property(e => e.UserTidsPwd).HasColumnName("USER_TIDS_PWD").HasMaxLength(1000);
            entity.Property(e => e.UserIsSuperAdmin).HasColumnName("USER_IS_SUPER_ADMIN").HasMaxLength(1);
        });

        // Admin mappings
        builder.Entity<AdmClient>(entity =>
        {
            entity.ToTable("ADM_CLIENT");
            entity.HasKey(e => e.ClientId);
        });

        builder.Entity<FmCompany>(entity =>
        {
            entity.ToTable("FM_COMPANY");
            entity.HasKey(e => e.CompCode);
            entity.Property(e => e.CompCode).HasColumnName("COMP_CODE").HasMaxLength(3);
            entity.Property(e => e.CompName).HasColumnName("COMP_NAME").HasMaxLength(60).IsRequired();
            entity.Property(e => e.ClientId).HasColumnName("CLIENT_ID").HasMaxLength(20);
            entity.Property(e => e.CompShortName).HasColumnName("COMP_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.CompNameInAr).HasColumnName("COMP_NAME_IN_AR").HasMaxLength(60);
            entity.Property(e => e.CompAdd1).HasColumnName("COMP_ADD_1").HasMaxLength(100);
            entity.Property(e => e.CompAdd2).HasColumnName("COMP_ADD_2").HasMaxLength(100);
            entity.Property(e => e.CompAdd3).HasColumnName("COMP_ADD_3").HasMaxLength(100);
            entity.Property(e => e.CompVatNo).HasColumnName("COMP_VAT_NO").HasMaxLength(100);
            entity.Property(e => e.CompBackgndColor).HasColumnName("COMP_BACKGND_COLOR").HasMaxLength(20);
            // NOT NULL, 10 chars — derived from the short name, so the copy is truncated to fit.
            entity.Property(e => e.CompHeader).HasColumnName("COMP_HEADER").HasMaxLength(10);
            entity.Property(e => e.CompCrUid).HasColumnName("COMP_CR_UID").HasMaxLength(10);
            entity.Property(e => e.CompCrDt).HasColumnName("COMP_CR_DT");
            entity.Property(e => e.CompUpdUid).HasColumnName("COMP_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.CompUpdDt).HasColumnName("COMP_UPD_DT");
            entity.Property(e => e.CompFrzFlag).HasColumnName("COMP_FRZ_FLAG");
        });

        builder.Entity<FmCurrency>(entity =>
        {
            entity.ToTable("FM_CURRENCY");
            entity.HasKey(e => e.CurrCode);
            entity.Property(e => e.CurrCode).HasColumnName("CURR_CODE").HasMaxLength(3);
            entity.Property(e => e.CurrName).HasColumnName("CURR_NAME").HasMaxLength(25);
            entity.Property(e => e.CurrDecimal).HasColumnName("CURR_DECIMAL");
            entity.Property(e => e.CurrUnitName).HasColumnName("CURR_UNIT_NAME").HasMaxLength(15);
            entity.Property(e => e.CurrFmtMask).HasColumnName("CURR_FMT_MASK").HasMaxLength(20);
            entity.Property(e => e.CurrTaxDecimal).HasColumnName("CURR_TAX_DECIMAL");
            entity.Property(e => e.CurrPosDecimal).HasColumnName("CURR_POS_DECIMAL");
            entity.Property(e => e.CurrFrzFlag).HasColumnName("CURR_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.CurrCrUid).HasColumnName("CURR_CR_UID").HasMaxLength(10);
            entity.Property(e => e.CurrCrDt).HasColumnName("CURR_CR_DT");
            entity.Property(e => e.CurrUpdUid).HasColumnName("CURR_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.CurrUpdDt).HasColumnName("CURR_UPD_DT");
            // CURR_SYS_ID (identity), CURR_ROW_VERSION and CLIENT_IDENTIFIER are left
            // unmapped: EF only selects mapped columns, and the identity column is
            // "GENERATED BY DEFAULT ON NULL", so Oracle fills it on insert.
        });

        builder.Entity<OmCountry>(entity =>
        {
            entity.ToTable("OM_COUNTRY");
            entity.HasKey(e => e.CouCode);
            entity.Property(e => e.CouCode).HasColumnName("COU_CODE").HasMaxLength(5).IsRequired();
            entity.Property(e => e.CouName).HasColumnName("COU_NAME").HasMaxLength(30).IsRequired();
            entity.Property(e => e.CouShortName).HasColumnName("COU_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.CouFrzFlag).HasColumnName("COU_FRZ_FLAG").HasMaxLength(1).HasDefaultValue("N");
            entity.Property(e => e.CouCrDt).HasColumnName("COU_CR_DT");
            entity.Property(e => e.CouCrUid).HasColumnName("COU_CR_UID").HasMaxLength(10);
            entity.Property(e => e.CouUpdUid).HasColumnName("COU_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.CouUpdDt).HasColumnName("COU_UPD_DT");
        });

        builder.Entity<OmCity>(entity =>
        {
            entity.ToTable("OM_CITY");
            // CIT_CODE is unique only within a country, so the key is the code+country pair.
            entity.HasKey(e => new { e.CitCode, e.CitCouCode });
            entity.Property(e => e.CitCode).HasColumnName("CIT_CODE").HasMaxLength(5).IsRequired();
            entity.Property(e => e.CitCouCode).HasColumnName("CIT_COU_CODE").HasMaxLength(5).IsRequired();
            entity.Property(e => e.CitName).HasColumnName("CIT_NAME").HasMaxLength(30);
            entity.Property(e => e.CitShortName).HasColumnName("CIT_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.CitFrzFlag).HasColumnName("CIT_FRZ_FLAG").HasMaxLength(1).HasDefaultValue("N");
            entity.Property(e => e.CitCrDt).HasColumnName("CIT_CR_DT");
            entity.Property(e => e.CitCrUid).HasColumnName("CIT_CR_UID").HasMaxLength(10);
            entity.Property(e => e.CitUpdUid).HasColumnName("CIT_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.CitUpdDt).HasColumnName("CIT_UPD_DT");
        });

        builder.Entity<OmArea>(entity =>
        {
            entity.ToTable("OM_AREA");
            // ARE_CODE is unique only within a city+country, so the key is the triple.
            entity.HasKey(e => new { e.AreCode, e.AreCitCode, e.AreCouCode });
            entity.Property(e => e.AreCode).HasColumnName("ARE_CODE").HasMaxLength(5).IsRequired();
            entity.Property(e => e.AreCitCode).HasColumnName("ARE_CIT_CODE").HasMaxLength(5).IsRequired();
            entity.Property(e => e.AreCouCode).HasColumnName("ARE_COU_CODE").HasMaxLength(5).IsRequired();
            entity.Property(e => e.AreName).HasColumnName("ARE_NAME").HasMaxLength(30);
            entity.Property(e => e.AreShortName).HasColumnName("ARE_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.AreFrzFlag).HasColumnName("ARE_FRZ_FLAG").HasMaxLength(1).HasDefaultValue("N");
            entity.Property(e => e.AreCrDt).HasColumnName("ARE_CR_DT");
            entity.Property(e => e.AreCrUid).HasColumnName("ARE_CR_UID").HasMaxLength(10);
            entity.Property(e => e.AreUpdUid).HasColumnName("ARE_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.AreUpdDt).HasColumnName("ARE_UPD_DT");
        });

        // ── Read-only lookup entities (keyless): back the LINQ replacements for the
        //    former hand-written Dapper queries. HasNoKey => query-only, never tracked. ──
        builder.Entity<FmCompAcntYear>(entity =>
        {
            entity.HasNoKey().ToTable("FM_COMP_ACNT_YEAR");
            entity.Property(e => e.CayCompCode).HasColumnName("CAY_COMP_CODE");
            entity.Property(e => e.CayAcntYear).HasColumnName("CAY_ACNT_YEAR");
            entity.Property(e => e.CayPrevCurrNext).HasColumnName("CAY_PREV_CURR_NEXT");
        });


        builder.Entity<OmTxnDocRange>(entity =>
        {
            entity.HasNoKey().ToTable("OM_TXN_DOC_RANGE");
            entity.Property(e => e.TxndCompCode).HasColumnName("TXND_COMP_CODE");
            entity.Property(e => e.TxndTxnCode).HasColumnName("TXND_TXN_CODE");
            entity.Property(e => e.TxndCurrNo).HasColumnName("TXND_CURR_NO");
        });

        builder.Entity<OmCompParameter>(entity =>
        {
            entity.HasNoKey().ToTable("OM_COMP_PARAMETER");
            entity.Property(e => e.ParaCompCode).HasColumnName("PARA_COMP_CODE");
            entity.Property(e => e.ParaCode).HasColumnName("PARA_CODE");
            entity.Property(e => e.ParaValue).HasColumnName("PARA_VALUE");
        });

        builder.Entity<OmTxnHardlink>(entity =>
        {
            entity.HasNoKey().ToTable("OM_TXN_HARDLINK");
            entity.Property(e => e.TxnhTxnCode).HasColumnName("TXNH_TXN_CODE");
            entity.Property(e => e.TxnhTtCode).HasColumnName("TXNH_TT_CODE");
        });

        builder.Entity<OmTxnType>(entity =>
        {
            entity.HasNoKey().ToTable("OM_TXN_TYPE");
            entity.Property(e => e.TtCode).HasColumnName("TT_CODE");
            entity.Property(e => e.TtDesc).HasColumnName("TT_DESC");
        });

        builder.Entity<OmTxnLink>(entity =>
        {
            entity.HasNoKey().ToTable("OM_TXN_LINK");
            entity.Property(e => e.TxnlTxnCode).HasColumnName("TXNL_TXN_CODE");
            entity.Property(e => e.TxnlPrevTxnCode).HasColumnName("TXNL_PREV_TXN_CODE");
        });

        builder.Entity<OmTxn>(entity =>
        {
            entity.HasNoKey().ToTable("OM_TXN");
            entity.Property(e => e.TxnCode).HasColumnName("TXN_CODE");
            entity.Property(e => e.TxnName).HasColumnName("TXN_NAME");
            entity.Property(e => e.TxnType).HasColumnName("TXN_TYPE");
        });

        builder.Entity<FmTransType>(entity =>
        {
            entity.HasNoKey().ToTable("FM_TRANS_TYPE");
            entity.Property(e => e.FttCode).HasColumnName("FTT_CODE");
            entity.Property(e => e.FttName).HasColumnName("FTT_NAME");
        });

        builder.Entity<FmTransaction>(entity =>
        {
            entity.HasNoKey().ToTable("FM_TRANSACTION");
            entity.Property(e => e.TranCode).HasColumnName("TRAN_CODE");
            entity.Property(e => e.TranName).HasColumnName("TRAN_NAME");
            entity.Property(e => e.TranType).HasColumnName("TRAN_TYPE");
        });

        builder.Entity<OmUom>(entity =>
        {
            entity.ToTable("OM_UOM");
            entity.HasKey(e => e.UomCode);
            entity.Property(e => e.UomCode).HasColumnName("UOM_CODE").HasMaxLength(3);
            entity.Property(e => e.UomName).HasColumnName("UOM_NAME").HasMaxLength(30).IsRequired();
            entity.Property(e => e.UomShortName).HasColumnName("UOM_SHORT_NAME").HasMaxLength(15).IsRequired();
            entity.Property(e => e.UomFrzFlag).HasColumnName("UOM_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.UomCrUid).HasColumnName("UOM_CR_UID").HasMaxLength(10);
            entity.Property(e => e.UomCrDt).HasColumnName("UOM_CR_DT");
            entity.Property(e => e.UomModUid).HasColumnName("UOM_MOD_UID").HasMaxLength(10);
            entity.Property(e => e.UomModDt).HasColumnName("UOM_MOD_DT");
        });

        builder.Entity<OmItem>(entity =>
        {
            entity.ToTable("OM_ITEM");
            entity.HasKey(e => e.ItemCode);
            entity.Property(e => e.ItemCode).HasColumnName("ITEM_CODE").HasMaxLength(20);
            entity.Property(e => e.ItemName).HasColumnName("ITEM_NAME").HasMaxLength(100);
            entity.Property(e => e.ItemShortName).HasColumnName("ITEM_SHORT_NAME").HasMaxLength(30);
            entity.Property(e => e.ItemLongName1).HasColumnName("ITEM_LONG_NAME_1").HasMaxLength(2000);
            entity.Property(e => e.ItemLongName2).HasColumnName("ITEM_LONG_NAME_2").HasMaxLength(2000);
            entity.Property(e => e.ItemIgCode).HasColumnName("ITEM_IG_CODE").HasMaxLength(5);
            entity.Property(e => e.ItemIsgCode).HasColumnName("ITEM_ISG_CODE").HasMaxLength(5);
            entity.Property(e => e.ItemItCode).HasColumnName("ITEM_IT_CODE").HasMaxLength(5);
            entity.Property(e => e.ItemIstCode).HasColumnName("ITEM_IST_CODE").HasMaxLength(5);
            entity.Property(e => e.ItemEqmtCode).HasColumnName("ITEM_EQMT_CODE").HasMaxLength(5);
            entity.Property(e => e.ItemSeqmtCode).HasColumnName("ITEM_SEQMT_CODE").HasMaxLength(5);
            entity.Property(e => e.ItemMakeCode).HasColumnName("ITEM_MAKE_CODE").HasMaxLength(5);
            entity.Property(e => e.ItemUomCode).HasColumnName("ITEM_UOM_CODE").HasMaxLength(3);
            entity.Property(e => e.ItemCategory).HasColumnName("ITEM_CATEGORY").HasMaxLength(1);
            entity.Property(e => e.ItemShelfMth).HasColumnName("ITEM_SHELF_MTH");
            entity.Property(e => e.ItemAbc).HasColumnName("ITEM_ABC").HasMaxLength(1);
            entity.Property(e => e.ItemVed).HasColumnName("ITEM_VED").HasMaxLength(1);
            entity.Property(e => e.ItemMinStk).HasColumnName("ITEM_MIN_STK");
            entity.Property(e => e.ItemMaxStk).HasColumnName("ITEM_MAX_STK");
            entity.Property(e => e.ItemRordLvl).HasColumnName("ITEM_RORD_LVL");
            entity.Property(e => e.ItemRordQty).HasColumnName("ITEM_RORD_QTY");
            entity.Property(e => e.ItemLeadTime).HasColumnName("ITEM_LEAD_TIME");
            entity.Property(e => e.ItemGrossWt).HasColumnName("ITEM_GROSS_WT");
            entity.Property(e => e.ItemNetWt).HasColumnName("ITEM_NET_WT");
            entity.Property(e => e.ItemVol).HasColumnName("ITEM_VOL");
            entity.Property(e => e.ItemPurPrice).HasColumnName("ITEM_PUR_PRICE");
            entity.Property(e => e.ItemBatchYn).HasColumnName("ITEM_BATCH_YN").HasMaxLength(1);
            entity.Property(e => e.ItemSupersededYn).HasColumnName("ITEM_SUPERSEDED_YN").HasMaxLength(1);
            entity.Property(e => e.ItemSnoYn).HasColumnName("ITEM_SNO_YN").HasMaxLength(1);
            entity.Property(e => e.ItemFrzFlag).HasColumnName("ITEM_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.ItemMultiFlag).HasColumnName("ITEM_MULTI_FLAG").HasMaxLength(1);
            entity.Property(e => e.ItemCompCode).HasColumnName("ITEM_COMP_CODE").HasMaxLength(3);
            entity.Property(e => e.ItemMrktngCost).HasColumnName("ITEM_MRKTNG_COST");
            entity.Property(e => e.ItemDesc).HasColumnName("ITEM_DESC").HasMaxLength(4000);
            entity.Property(e => e.ItemWac).HasColumnName("ITEM_WAC");
            entity.Property(e => e.ItemArabic).HasColumnName("ITEM_ARABIC").HasMaxLength(100);
            entity.Property(e => e.ItemVatPerc).HasColumnName("ITEM_VAT_PERC");
            entity.Property(e => e.ItemVatVal).HasColumnName("ITEM_VAT_VAL");
            entity.Property(e => e.ItemExpiryYn).HasColumnName("ITEM_EXPIRY_YN").HasMaxLength(1);
            entity.Property(e => e.ItemExpDate).HasColumnName("ITEM_EXP_DATE");
            entity.Property(e => e.ItemBrand).HasColumnName("ITEM_BRAND").HasMaxLength(100);
            entity.Property(e => e.ItemCrUid).HasColumnName("ITEM_CR_UID").HasMaxLength(10);
            entity.Property(e => e.ItemCrDt).HasColumnName("ITEM_CR_DT");
            entity.Property(e => e.ItemUpdUid).HasColumnName("ITEM_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.ItemUpdDt).HasColumnName("ITEM_UPD_DT");
        });

        builder.Entity<OmItemUom>(entity =>
        {
            entity.ToTable("OM_ITEM_UOM");
            entity.HasKey(e => new { e.IuItemCode, e.IuUomCode });
            entity.Property(e => e.IuItemCode).HasColumnName("IU_ITEM_CODE").HasMaxLength(20);
            entity.Property(e => e.IuUomCode).HasColumnName("IU_UOM_CODE").HasMaxLength(3);
            entity.Property(e => e.IuMaxLoose).HasColumnName("IU_MAX_LOOSE");
            entity.Property(e => e.IuUnits).HasColumnName("IU_UNITS");
            entity.Property(e => e.IuWeight).HasColumnName("IU_WEIGHT");
            entity.Property(e => e.IuWidth).HasColumnName("IU_WIDTH");
            entity.Property(e => e.IuLength).HasColumnName("IU_LENGTH");
            entity.Property(e => e.IuHeight).HasColumnName("IU_HEIGHT");
            entity.Property(e => e.IuFrzFlag).HasColumnName("IU_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.IuCbm).HasColumnName("IU_CBM");
            entity.Property(e => e.Iu20gp).HasColumnName("IU_20GP");
            entity.Property(e => e.Iu40hq).HasColumnName("IU_40HQ");
            entity.Property(e => e.IuNoOfUnInPallets).HasColumnName("IU_NO_OF_UN_IN_PALLETS");
            entity.Property(e => e.IuNetWt).HasColumnName("IU_NET_WT");
            entity.Property(e => e.IuGrossWt).HasColumnName("IU_GROSS_WT");
            entity.Property(e => e.IuCrUid).HasColumnName("IU_CR_UID").HasMaxLength(10);
            entity.Property(e => e.IuCrDt).HasColumnName("IU_CR_DT");
            entity.Property(e => e.IuUpdUid).HasColumnName("IU_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.IuUpdDt).HasColumnName("IU_UPD_DT");
        });

        builder.Entity<OmSuppItem>(entity =>
        {
            entity.ToTable("OM_SUPP_ITEM");
            entity.HasKey(e => new { e.SiSuppCode, e.SiItemCode, e.SiCompCode, e.SiUomCode, e.SiEffFrmDt });
            entity.Property(e => e.SiSuppCode).HasColumnName("SI_SUPP_CODE").HasMaxLength(6);
            entity.Property(e => e.SiItemCode).HasColumnName("SI_ITEM_CODE").HasMaxLength(20);
            entity.Property(e => e.SiCompCode).HasColumnName("SI_COMP_CODE").HasMaxLength(3);
            entity.Property(e => e.SiUomCode).HasColumnName("SI_UOM_CODE").HasMaxLength(3);
            entity.Property(e => e.SiEffFrmDt).HasColumnName("SI_EFF_FRM_DT");
            entity.Property(e => e.SiEffToDt).HasColumnName("SI_EFF_TO_DT");
            entity.Property(e => e.SiPerc).HasColumnName("SI_PERC");
            entity.Property(e => e.SiRate).HasColumnName("SI_RATE");
            entity.Property(e => e.SiSuppItemCode).HasColumnName("SI_SUPP_ITEM_CODE").HasMaxLength(50);
            entity.Property(e => e.SiBarCode).HasColumnName("SI_BAR_CODE").HasMaxLength(200);
            entity.Property(e => e.SiFrzFlag).HasColumnName("SI_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.SiCrUid).HasColumnName("SI_CR_UID").HasMaxLength(10);
            entity.Property(e => e.SiCrDt).HasColumnName("SI_CR_DT");
            entity.Property(e => e.SiUpdUid).HasColumnName("SI_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.SiUpdDt).HasColumnName("SI_UPD_DT");
        });

        builder.Entity<OmItemUomBarcode>(entity =>
        {
            entity.ToTable("OM_ITEM_UOM_BARCODE");
            entity.HasKey(e => e.IubSysId);
            entity.Property(e => e.IubSysId).HasColumnName("IUB_SYS_ID").ValueGeneratedNever();
            entity.Property(e => e.IubItemCode).HasColumnName("IUB_ITEM_CODE").HasMaxLength(20);
            entity.Property(e => e.IubUomCode).HasColumnName("IUB_UOM_CODE").HasMaxLength(3);
            entity.Property(e => e.IubBarCode).HasColumnName("IUB_BAR_CODE").HasMaxLength(200);
            entity.Property(e => e.IubRowVer).HasColumnName("IUB_ROW_VER");
            entity.Property(e => e.IubCrUid).HasColumnName("IUB_CR_UID").HasMaxLength(10);
            entity.Property(e => e.IubCrDt).HasColumnName("IUB_CR_DT");
            entity.Property(e => e.IubUpdUid).HasColumnName("IUB_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.IubUpdDt).HasColumnName("IUB_UPD_DT");
        });

        builder.Entity<OsLocnCurrStk>(entity =>
        {
            // A VIEW, not a table — ToView keeps EF from ever trying to write it.
            entity.HasNoKey().ToView("OS_LOCN_CURR_STK");
            entity.Property(e => e.LcsCompCode).HasColumnName("LCS_COMP_CODE");
            entity.Property(e => e.LcsLocnCode).HasColumnName("LCS_LOCN_CODE");
            entity.Property(e => e.LcsItemCode).HasColumnName("LCS_ITEM_CODE");
            entity.Property(e => e.LcsStkQtyBu).HasColumnName("LCS_STK_QTY_BU");
            entity.Property(e => e.LcsRcvdQtyBu).HasColumnName("LCS_RCVD_QTY_BU");
            entity.Property(e => e.LcsIssdQtyBu).HasColumnName("LCS_ISSD_QTY_BU");
            entity.Property(e => e.LcsResvQtyBu).HasColumnName("LCS_RESV_QTY_BU");
        });

        builder.Entity<OmExpense>(entity =>
        {
            entity.ToTable("OM_EXPENSE");
            entity.HasKey(e => e.ExpCode);
            entity.Property(e => e.ExpCode).HasColumnName("EXP_CODE").HasMaxLength(5).IsRequired();
            entity.Property(e => e.ExpName).HasColumnName("EXP_NAME").HasMaxLength(30).IsRequired();
            entity.Property(e => e.ExpShortName).HasColumnName("EXP_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.ExpMainAcntCode).HasColumnName("EXP_MAIN_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.ExpSubAcntCode).HasColumnName("EXP_SUB_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.ExpAllocBy).HasColumnName("EXP_ALLOC_BY").HasMaxLength(1);
            entity.Property(e => e.ExpFrzFlag).HasColumnName("EXP_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.ExpCrDt).HasColumnName("EXP_CR_DT");
            entity.Property(e => e.ExpCrUid).HasColumnName("EXP_CR_UID").HasMaxLength(10);
            entity.Property(e => e.ExpModDt).HasColumnName("EXP_MOD_DT");
            entity.Property(e => e.ExpModUid).HasColumnName("EXP_MOD_UID").HasMaxLength(10);
        });

        builder.Entity<OmReason>(entity =>
        {
            entity.ToTable("OM_REASON");
            entity.HasKey(e => e.ResCode);
            entity.Property(e => e.ResCode).HasColumnName("RES_CODE").HasMaxLength(5).IsRequired();
            entity.Property(e => e.ResName).HasColumnName("RES_NAME").HasMaxLength(30).IsRequired();
            entity.Property(e => e.ResShortName).HasColumnName("RES_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.ResFrzFlag).HasColumnName("RES_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.ResCrDt).HasColumnName("RES_CR_DT");
            entity.Property(e => e.ResCrUid).HasColumnName("RES_CR_UID").HasMaxLength(10);
            entity.Property(e => e.ResUpdUid).HasColumnName("RES_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.ResUpdDt).HasColumnName("RES_UPD_DT");
            // RES_SYS_ID (identity) and RES_REV_NO are intentionally unmapped.
        });

        builder.Entity<OmTerm>(entity =>
        {
            entity.ToTable("OM_TERM");
            entity.HasKey(e => e.TermCode);
            entity.Property(e => e.TermCode).HasColumnName("TERM_CODE").HasMaxLength(5).IsRequired();
            entity.Property(e => e.TermShortName).HasColumnName("TERM_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.TermName).HasColumnName("TERM_NAME").HasMaxLength(2000).IsRequired();
            entity.Property(e => e.TermDays).HasColumnName("TERM_DAYS");
            entity.Property(e => e.TermGraceDays).HasColumnName("TERM_GRACE_DAYS");
            entity.Property(e => e.TermFixedDueDt).HasColumnName("TERM_FIXED_DUE_DT");
            entity.Property(e => e.TermDueCalcFrom).HasColumnName("TERM_DUE_CALC_FROM").HasMaxLength(1);
            entity.Property(e => e.TermLeadTime).HasColumnName("TERM_LEAD_TIME");
            entity.Property(e => e.TermPdcGraceDays).HasColumnName("TERM_PDC_GRACE_DAYS");
            entity.Property(e => e.TermLcMandatoryYn).HasColumnName("TERM_LC_MANDATORY_YN").HasMaxLength(1);
            entity.Property(e => e.TermLpoMandatoryYn).HasColumnName("TERM_LPO_MANDATORY_YN").HasMaxLength(1);
            entity.Property(e => e.TermCreditBalYn).HasColumnName("TERM_CREDIT_BAL_YN").HasMaxLength(1);
            entity.Property(e => e.TermPaymentPerc1).HasColumnName("TERM_PAYMENT_PERC_1");
            entity.Property(e => e.TermAddMonths1).HasColumnName("TERM_ADD_MONTHS_1");
            entity.Property(e => e.TermCalFiscal1).HasColumnName("TERM_CAL_FISCAL_1").HasMaxLength(1);
            entity.Property(e => e.TermCreditDays1).HasColumnName("TERM_CREDIT_DAYS_1");
            entity.Property(e => e.TermCbPdcNormal1).HasColumnName("TERM_CB_PDC_NORMAL_1").HasMaxLength(1);
            entity.Property(e => e.TermPaymentPerc2).HasColumnName("TERM_PAYMENT_PERC_2");
            entity.Property(e => e.TermAddMonths2).HasColumnName("TERM_ADD_MONTHS_2");
            entity.Property(e => e.TermCalFiscal2).HasColumnName("TERM_CAL_FISCAL_2").HasMaxLength(1);
            entity.Property(e => e.TermCreditDays2).HasColumnName("TERM_CREDIT_DAYS_2");
            entity.Property(e => e.TermCbPdcNormal2).HasColumnName("TERM_CB_PDC_NORMAL_2").HasMaxLength(1);
            entity.Property(e => e.TermPaymentPerc3).HasColumnName("TERM_PAYMENT_PERC_3");
            entity.Property(e => e.TermAddMonths3).HasColumnName("TERM_ADD_MONTHS_3");
            entity.Property(e => e.TermCalFiscal3).HasColumnName("TERM_CAL_FISCAL_3").HasMaxLength(1);
            entity.Property(e => e.TermCreditDays3).HasColumnName("TERM_CREDIT_DAYS_3");
            entity.Property(e => e.TermCbPdcNormal3).HasColumnName("TERM_CB_PDC_NORMAL_3").HasMaxLength(1);
            entity.Property(e => e.TermPaymentPerc4).HasColumnName("TERM_PAYMENT_PERC_4");
            entity.Property(e => e.TermAddMonths4).HasColumnName("TERM_ADD_MONTHS_4");
            entity.Property(e => e.TermCalFiscal4).HasColumnName("TERM_CAL_FISCAL_4").HasMaxLength(1);
            entity.Property(e => e.TermCreditDays4).HasColumnName("TERM_CREDIT_DAYS_4");
            entity.Property(e => e.TermCbPdcNormal4).HasColumnName("TERM_CB_PDC_NORMAL_4").HasMaxLength(1);
            entity.Property(e => e.TermFrzFlag).HasColumnName("TERM_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.TermBlName).HasColumnName("TERM_BL_NAME").HasMaxLength(2000);
            entity.Property(e => e.TermBlShortName).HasColumnName("TERM_BL_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.TermCrDt).HasColumnName("TERM_CR_DT");
            entity.Property(e => e.TermCrUid).HasColumnName("TERM_CR_UID").HasMaxLength(10);
            entity.Property(e => e.TermUpdUid).HasColumnName("TERM_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.TermUpdDt).HasColumnName("TERM_UPD_DT");
        });

        builder.Entity<OmSalesman>(entity =>
        {
            entity.ToTable("OM_SALESMAN");
            entity.HasKey(e => e.SmCode);
            entity.Property(e => e.SmCode).HasColumnName("SM_CODE").HasMaxLength(5).IsRequired();
            entity.Property(e => e.SmName).HasColumnName("SM_NAME").HasMaxLength(30).IsRequired();
            entity.Property(e => e.SmDesc).HasColumnName("SM_DESC").HasMaxLength(30);
            entity.Property(e => e.SmShortName).HasColumnName("SM_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.SmSupervisorCode).HasColumnName("SM_SUPERVISOR_CODE").HasMaxLength(5);
            entity.Property(e => e.SmEmpCode).HasColumnName("SM_EMP_CODE").HasMaxLength(5);
            entity.Property(e => e.SmFrzFlag).HasColumnName("SM_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.SmFrzFlagDt).HasColumnName("SM_FRZ_FLAG_DT");
            entity.Property(e => e.SmDeviceId).HasColumnName("SM_DEVICE_ID").HasMaxLength(100);
            entity.Property(e => e.SmAuthPin).HasColumnName("SM_AUTH_PIN").HasMaxLength(10);
            entity.Property(e => e.SmCrUid).HasColumnName("SM_CR_UID").HasMaxLength(10);
            entity.Property(e => e.SmCrDt).HasColumnName("SM_CR_DT");
            entity.Property(e => e.SmUpdUid).HasColumnName("SM_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.SmUpdDt).HasColumnName("SM_UPD_DT");
            // SM_SYS_ID (identity) and SM_REV_NO are intentionally unmapped.
        });

        builder.Entity<OmSalesmanComp>(entity =>
        {
            entity.ToTable("OM_SALESMAN_COMP");
            // Key order must match MasterDef.KeyProps — that's the order EF's FindAsync expects.
            entity.HasKey(e => new { e.SmcCode, e.SmcCompCode });
            entity.Property(e => e.SmcCode).HasColumnName("SMC_CODE").HasMaxLength(5);
            entity.Property(e => e.SmcCompCode).HasColumnName("SMC_COMP_CODE").HasMaxLength(3);
            entity.Property(e => e.SmcFrzFlag).HasColumnName("SMC_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.SmcCrDt).HasColumnName("SMC_CR_DT");
            entity.Property(e => e.SmcCrUid).HasColumnName("SMC_CR_UID").HasMaxLength(10);
            entity.Property(e => e.SmcUpdUid).HasColumnName("SMC_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.SmcUpdDt).HasColumnName("SMC_UPD_DT");
        });

        builder.Entity<OmSalesmanCompDivn>(entity =>
        {
            entity.ToTable("OM_SALESMAN_COMP_DIVN");
            entity.HasKey(e => new { e.SmcdCode, e.SmcdCompCode, e.SmcdDivnCode });
            entity.Property(e => e.SmcdCode).HasColumnName("SMCD_CODE").HasMaxLength(5);
            entity.Property(e => e.SmcdCompCode).HasColumnName("SMCD_COMP_CODE").HasMaxLength(3);
            entity.Property(e => e.SmcdDivnCode).HasColumnName("SMCD_DIVN_CODE").HasMaxLength(6);
            entity.Property(e => e.SmcdFrzFlag).HasColumnName("SMCD_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.SmcdFrzFlagDt).HasColumnName("SMCD_FRZ_FLAG_DT");
            entity.Property(e => e.SmcdCrDt).HasColumnName("SMCD_CR_DT");
            entity.Property(e => e.SmcdCrUid).HasColumnName("SMCD_CR_UID").HasMaxLength(10);
            entity.Property(e => e.SmcdUpdUid).HasColumnName("SMCD_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.SmcdUpdDt).HasColumnName("SMCD_UPD_DT");
        });

        builder.Entity<FmMainAccount>(entity =>
        {
            entity.ToTable("FM_MAIN_ACCOUNT");
            entity.HasKey(e => e.MainAcntCode);
            entity.Property(e => e.MainAcntCode).HasColumnName("MAIN_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.MainAcntName).HasColumnName("MAIN_ACNT_NAME").HasMaxLength(60).IsRequired();
            entity.Property(e => e.MainAcntShortName).HasColumnName("MAIN_ACNT_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.MainAcntCatg).HasColumnName("MAIN_ACNT_CATG").HasMaxLength(2);
            entity.Property(e => e.MainCtlAcntFlag).HasColumnName("MAIN_CTL_ACNT_FLAG").HasMaxLength(1);
            entity.Property(e => e.MainAcntType).HasColumnName("MAIN_ACNT_TYPE").HasMaxLength(1);
            entity.Property(e => e.MainOpenEntryFlag).HasColumnName("MAIN_OPEN_ENTRY_FLAG").HasMaxLength(1);
            entity.Property(e => e.MainDesc).HasColumnName("MAIN_DESC").HasMaxLength(2000);
            entity.Property(e => e.MainFrzFlag).HasColumnName("MAIN_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.MainInterCompYn).HasColumnName("MAIN_INTER_COMP_YN").HasMaxLength(1);
            entity.Property(e => e.MainBsLvlCode).HasColumnName("MAIN_BS_LVL_CODE").HasMaxLength(6);
            entity.Property(e => e.MainIeLvlCode).HasColumnName("MAIN_IE_LVL_CODE").HasMaxLength(6);
            entity.Property(e => e.MainTrnNo).HasColumnName("MAIN_TRN_NO").HasMaxLength(100);
            entity.Property(e => e.MainCrUid).HasColumnName("MAIN_CR_UID").HasMaxLength(10);
            entity.Property(e => e.MainCrDt).HasColumnName("MAIN_CR_DT");
            entity.Property(e => e.MainUpdUid).HasColumnName("MAIN_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.MainUpdDt).HasColumnName("MAIN_UPD_DT");
        });

        builder.Entity<FmSubAccount>(entity =>
        {
            entity.ToTable("FM_SUB_ACCOUNT");
            entity.HasKey(e => e.SubAcntCode);
            entity.Property(e => e.SubAcntCode).HasColumnName("SUB_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.SubAcntName).HasColumnName("SUB_ACNT_NAME").HasMaxLength(60).IsRequired();
            entity.Property(e => e.SubAcntShortName).HasColumnName("SUB_ACNT_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.SubDesc).HasColumnName("SUB_DESC").HasMaxLength(2000);
            entity.Property(e => e.SubFrzFlag).HasColumnName("SUB_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.SubInterCompYn).HasColumnName("SUB_INTER_COMP_YN").HasMaxLength(1);
            entity.Property(e => e.SubVatNo).HasColumnName("SUB_VAT_NO").HasMaxLength(100);
            entity.Property(e => e.SubCrUid).HasColumnName("SUB_CR_UID").HasMaxLength(10);
            entity.Property(e => e.SubCrDt).HasColumnName("SUB_CR_DT");
            entity.Property(e => e.SubUpdUid).HasColumnName("SUB_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.SubUpdDt).HasColumnName("SUB_UPD_DT");
        });

        builder.Entity<FmMainSub>(entity =>
        {
            entity.ToTable("FM_MAIN_SUB");
            entity.HasKey(e => new { e.MsMainAcntCode, e.MsSubAcntCode });
            entity.Property(e => e.MsMainAcntCode).HasColumnName("MS_MAIN_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.MsSubAcntCode).HasColumnName("MS_SUB_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.MsMainAcntName).HasColumnName("MS_MAIN_ACNT_NAME").HasMaxLength(60);
            entity.Property(e => e.MsSubAcntName).HasColumnName("MS_SUB_ACNT_NAME").HasMaxLength(60);
            entity.Property(e => e.MsSubAcntShortName).HasColumnName("MS_SUB_ACNT_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.MsCrUid).HasColumnName("MS_CR_UID").HasMaxLength(10);
            entity.Property(e => e.MsCrDt).HasColumnName("MS_CR_DT");
            entity.Property(e => e.MsUpdUid).HasColumnName("MS_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.MsUpdDt).HasColumnName("MS_UPD_DT");
        });

        builder.Entity<OmCustGroupType>(entity =>
        {
            entity.ToTable("OM_CUST_GROUP_TYPE");
            entity.HasKey(e => e.CgtCode);
            entity.Property(e => e.CgtCode).HasColumnName("CGT_CODE").HasMaxLength(6);
            entity.Property(e => e.CgtName).HasColumnName("CGT_NAME").HasMaxLength(30).IsRequired();
            entity.Property(e => e.CgtShortName).HasColumnName("CGT_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.CgtFrzFlag).HasColumnName("CGT_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.CgtCrUid).HasColumnName("CGT_CR_UID").HasMaxLength(10);
            entity.Property(e => e.CgtCrDt).HasColumnName("CGT_CR_DT");
            entity.Property(e => e.CgtUpdUid).HasColumnName("CGT_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.CgtUpdDt).HasColumnName("CGT_UPD_DT");
        });

        builder.Entity<OmSuppCategory>(entity =>
        {
            entity.ToTable("OM_SUPP_CATEGORY");
            entity.HasKey(e => e.ScCode);
            entity.Property(e => e.ScCode).HasColumnName("SC_CODE").HasMaxLength(5);
            entity.Property(e => e.ScName).HasColumnName("SC_NAME").HasMaxLength(30).IsRequired();
            entity.Property(e => e.ScShortName).HasColumnName("SC_SHORT_NAME").HasMaxLength(15).IsRequired();
            entity.Property(e => e.ScFrzFlag).HasColumnName("SC_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.ScCrUid).HasColumnName("SC_CR_UID").HasMaxLength(10);
            entity.Property(e => e.ScCrDt).HasColumnName("SC_CR_DT");
            entity.Property(e => e.ScUpdUid).HasColumnName("SC_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.ScUpdDt).HasColumnName("SC_UPD_DT");
        });

        builder.Entity<OmSupplier>(entity =>
        {
            entity.ToTable("OM_SUPPLIER");
            entity.HasKey(e => e.SuppCode);
            entity.Property(e => e.SuppCode).HasColumnName("SUPP_CODE").HasMaxLength(6);
            entity.Property(e => e.SuppMainAcntCode).HasColumnName("SUPP_MAIN_ACNT_CODE").HasMaxLength(6).IsRequired();
            entity.Property(e => e.SuppName).HasColumnName("SUPP_NAME").HasMaxLength(60).IsRequired();
            entity.Property(e => e.SuppShortName).HasColumnName("SUPP_SHORT_NAME").HasMaxLength(15).IsRequired();
            entity.Property(e => e.SuppLongName).HasColumnName("SUPP_LONG_NAME").HasMaxLength(2000);
            entity.Property(e => e.SuppChequeName).HasColumnName("SUPP_CHEQUE_NAME").HasMaxLength(60);
            entity.Property(e => e.SuppAdd1).HasColumnName("SUPP_ADD_1").HasMaxLength(60);
            entity.Property(e => e.SuppAdd2).HasColumnName("SUPP_ADD_2").HasMaxLength(60);
            entity.Property(e => e.SuppAdd3).HasColumnName("SUPP_ADD_3").HasMaxLength(60);
            entity.Property(e => e.SuppContact).HasColumnName("SUPP_CONTACT").HasMaxLength(15);
            entity.Property(e => e.SuppPhone).HasColumnName("SUPP_PHONE").HasMaxLength(30);
            entity.Property(e => e.SuppTelexFax).HasColumnName("SUPP_TELEX_FAX").HasMaxLength(30);
            entity.Property(e => e.SuppEmail).HasColumnName("SUPP_EMAIL").HasMaxLength(30);
            entity.Property(e => e.SuppCrLmtAmt).HasColumnName("SUPP_CR_LMT_AMT");
            entity.Property(e => e.SuppCrLmtDays).HasColumnName("SUPP_CR_LMT_DAYS");
            entity.Property(e => e.SuppCouCode).HasColumnName("SUPP_COU_CODE").HasMaxLength(5).IsRequired();
            entity.Property(e => e.SuppCitCode).HasColumnName("SUPP_CIT_CODE").HasMaxLength(5).IsRequired();
            entity.Property(e => e.SuppAreCode).HasColumnName("SUPP_ARE_CODE").HasMaxLength(5).IsRequired();
            entity.Property(e => e.SuppScCode).HasColumnName("SUPP_SC_CODE").HasMaxLength(5).IsRequired();
            entity.Property(e => e.SuppBankAcnt).HasColumnName("SUPP_BANK_ACNT").HasMaxLength(15);
            entity.Property(e => e.SuppBankName).HasColumnName("SUPP_BANK_NAME").HasMaxLength(30);
            entity.Property(e => e.SuppBankBranch).HasColumnName("SUPP_BANK_BRANCH").HasMaxLength(30);
            entity.Property(e => e.SuppRemarks).HasColumnName("SUPP_REMARKS").HasMaxLength(2000);
            entity.Property(e => e.SuppFrzFlag).HasColumnName("SUPP_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.SuppVatNo).HasColumnName("SUPP_VAT_NO").HasMaxLength(100);
            entity.Property(e => e.SuppCrUid).HasColumnName("SUPP_CR_UID").HasMaxLength(10);
            entity.Property(e => e.SuppCrDt).HasColumnName("SUPP_CR_DT");
            entity.Property(e => e.SuppUpdUid).HasColumnName("SUPP_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.SuppUpdDt).HasColumnName("SUPP_UPD_DT");
        });

        builder.Entity<OmSuppBank>(entity =>
        {
            entity.ToTable("OM_SUPP_BANK");
            entity.HasKey(e => new { e.SbSuppCode, e.SbBnkId });
            entity.Property(e => e.SbSuppCode).HasColumnName("SB_SUPP_CODE").HasMaxLength(6);
            entity.Property(e => e.SbBnkId).HasColumnName("SB_BNK_ID").HasMaxLength(15);
            entity.Property(e => e.SbBranch).HasColumnName("SB_BRANCH").HasMaxLength(30).IsRequired();
            entity.Property(e => e.SbAcntNo).HasColumnName("SB_ACNT_NO").HasMaxLength(15);
            entity.Property(e => e.SbFrzFlag).HasColumnName("SB_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.SbCrUid).HasColumnName("SB_CR_UID").HasMaxLength(10);
            entity.Property(e => e.SbCrDt).HasColumnName("SB_CR_DT");
            entity.Property(e => e.SbUpdUid).HasColumnName("SB_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.SbUpdDt).HasColumnName("SB_UPD_DT");
        });

        builder.Entity<OmSuppTerm>(entity =>
        {
            entity.ToTable("OM_SUPP_TERM");
            entity.HasKey(e => new { e.StSuppCode, e.StTermCode });
            entity.Property(e => e.StSuppCode).HasColumnName("ST_SUPP_CODE").HasMaxLength(6);
            entity.Property(e => e.StTermCode).HasColumnName("ST_TERM_CODE").HasMaxLength(5);
            entity.Property(e => e.StFrzFlag).HasColumnName("ST_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.StCrUid).HasColumnName("ST_CR_UID").HasMaxLength(10);
            entity.Property(e => e.StCrDt).HasColumnName("ST_CR_DT");
            entity.Property(e => e.StUpdUid).HasColumnName("ST_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.StUpdDt).HasColumnName("ST_UPD_DT");
        });

        builder.Entity<OmItemGroup>(entity =>
        {
            entity.ToTable("OM_ITEM_GROUP");
            entity.HasKey(e => e.IgCode);
            entity.Property(e => e.IgCode).HasColumnName("IG_CODE").HasMaxLength(5);
            entity.Property(e => e.IgName).HasColumnName("IG_NAME").HasMaxLength(30).IsRequired();
            entity.Property(e => e.IgShortName).HasColumnName("IG_SHORT_NAME").HasMaxLength(15).IsRequired();
            entity.Property(e => e.IgCompCode).HasColumnName("IG_COMP_CODE").HasMaxLength(3);
            entity.Property(e => e.IgDivnCode).HasColumnName("IG_DIVN_CODE").HasMaxLength(6);
            entity.Property(e => e.IgFrzFlag).HasColumnName("IG_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.IgCrUid).HasColumnName("IG_CR_UID").HasMaxLength(10);
            entity.Property(e => e.IgCrDt).HasColumnName("IG_CR_DT");
            entity.Property(e => e.IgUpdUid).HasColumnName("IG_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.IgUpdDt).HasColumnName("IG_UPD_DT");
        });

        builder.Entity<OmItemSubGroup>(entity =>
        {
            entity.ToTable("OM_ITEM_SUB_GROUP");
            entity.HasKey(e => new { e.IsgIgCode, e.IsgCode });
            entity.Property(e => e.IsgIgCode).HasColumnName("ISG_IG_CODE").HasMaxLength(5);
            entity.Property(e => e.IsgCode).HasColumnName("ISG_CODE").HasMaxLength(5);
            entity.Property(e => e.IsgName).HasColumnName("ISG_NAME").HasMaxLength(30).IsRequired();
            entity.Property(e => e.IsgShortName).HasColumnName("ISG_SHORT_NAME").HasMaxLength(15).IsRequired();
            entity.Property(e => e.IsgFrzFlag).HasColumnName("ISG_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.IsgCrUid).HasColumnName("ISG_CR_UID").HasMaxLength(10);
            entity.Property(e => e.IsgCrDt).HasColumnName("ISG_CR_DT");
            entity.Property(e => e.IsgUpdUid).HasColumnName("ISG_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.IsgUpdDt).HasColumnName("ISG_UPD_DT");
        });

        builder.Entity<OmItemGroupDivision>(entity =>
        {
            entity.ToTable("OM_ITEM_GROUP_DIVISION");
            entity.HasKey(e => new { e.IgdCode, e.IgdCompCode, e.IgdDivnCode });
            entity.Property(e => e.IgdCode).HasColumnName("IGD_CODE").HasMaxLength(5);
            entity.Property(e => e.IgdCompCode).HasColumnName("IGD_COMP_CODE").HasMaxLength(3);
            entity.Property(e => e.IgdDivnCode).HasColumnName("IGD_DIVN_CODE").HasMaxLength(6);
            entity.Property(e => e.IgdFrzFlag).HasColumnName("IGD_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.IgdDftFlag).HasColumnName("IGD_DFT_FLAG").HasMaxLength(1);
            entity.Property(e => e.IgdCrUid).HasColumnName("IGD_CR_UID").HasMaxLength(10);
            entity.Property(e => e.IgdCrDt).HasColumnName("IGD_CR_DT");
            entity.Property(e => e.IgdUpdUid).HasColumnName("IGD_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.IgdUpdDt).HasColumnName("IGD_UPD_DT");
        });

        builder.Entity<OmItemType>(entity =>
        {
            entity.ToTable("OM_ITEM_TYPE");
            entity.HasKey(e => e.ItCode);
            entity.Property(e => e.ItCode).HasColumnName("IT_CODE").HasMaxLength(10);
            entity.Property(e => e.ItName).HasColumnName("IT_NAME").HasMaxLength(20);
            entity.Property(e => e.ItShortName).HasColumnName("IT_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.ItFrzFlag).HasColumnName("IT_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.ItCrUid).HasColumnName("IT_CR_UID").HasMaxLength(10);
            entity.Property(e => e.ItCrDt).HasColumnName("IT_CR_DT");
            entity.Property(e => e.ItModUid).HasColumnName("IT_MOD_UID").HasMaxLength(10);
            entity.Property(e => e.ItModDt).HasColumnName("IT_MOD_DT");
        });

        builder.Entity<OmItemSubType>(entity =>
        {
            entity.ToTable("OM_ITEM_SUB_TYPE");
            entity.HasKey(e => new { e.IstItCode, e.IstCode });
            entity.Property(e => e.IstItCode).HasColumnName("IST_IT_CODE").HasMaxLength(5);
            entity.Property(e => e.IstCode).HasColumnName("IST_CODE").HasMaxLength(5);
            entity.Property(e => e.IstName).HasColumnName("IST_NAME").HasMaxLength(30).IsRequired();
            entity.Property(e => e.IstShortName).HasColumnName("IST_SHORT_NAME").HasMaxLength(15).IsRequired();
            entity.Property(e => e.IstFrzFlag).HasColumnName("IST_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.IstCrUid).HasColumnName("IST_CR_UID").HasMaxLength(10);
            entity.Property(e => e.IstCrDt).HasColumnName("IST_CR_DT");
            entity.Property(e => e.IstModUid).HasColumnName("IST_MOD_UID").HasMaxLength(10);
            entity.Property(e => e.IstModDt).HasColumnName("IST_MOD_DT");
        });

        builder.Entity<OmCustGroup>(entity =>
        {
            entity.ToTable("OM_CUST_GROUP");
            entity.HasKey(e => e.CgCode);
            entity.Property(e => e.CgCode).HasColumnName("CG_CODE").HasMaxLength(5);
            entity.Property(e => e.CgType).HasColumnName("CG_TYPE").HasMaxLength(6);
            entity.Property(e => e.CgName).HasColumnName("CG_NAME").HasMaxLength(30).IsRequired();
            entity.Property(e => e.CgShortName).HasColumnName("CG_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.CgFrzFlg).HasColumnName("CG_FRZ_FLG").HasMaxLength(1);
            entity.Property(e => e.CgGroupMatchAllow).HasColumnName("CG_GROUP_MATCH_ALLOW").HasMaxLength(1);
            entity.Property(e => e.CgGroupFocYn).HasColumnName("CG_GROUP_FOC_YN").HasMaxLength(1);
            entity.Property(e => e.CgCrUid).HasColumnName("CG_CR_UID").HasMaxLength(10);
            entity.Property(e => e.CgCrDt).HasColumnName("CG_CR_DT");
            entity.Property(e => e.CgUpdUid).HasColumnName("CG_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.CgUpdDt).HasColumnName("CG_UPD_DT");
        });

        builder.Entity<OmCustomer>(entity =>
        {
            entity.ToTable("OM_CUSTOMER");
            entity.HasKey(e => e.CustCode);
            entity.Property(e => e.CustCode).HasColumnName("CUST_CODE").HasMaxLength(6).IsRequired();
            entity.Property(e => e.CustName).HasColumnName("CUST_NAME").HasMaxLength(60).IsRequired();
            entity.Property(e => e.CustShortName).HasColumnName("CUST_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.CustLongName).HasColumnName("CUST_LONG_NAME").HasMaxLength(2000);
            entity.Property(e => e.CustParentName).HasColumnName("CUST_PARENT_NAME").HasMaxLength(30);
            entity.Property(e => e.CustType).HasColumnName("CUST_TYPE").HasMaxLength(6);
            entity.Property(e => e.CustCgCode).HasColumnName("CUST_CG_CODE").HasMaxLength(5);
            entity.Property(e => e.CustMainAcntCode).HasColumnName("CUST_MAIN_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.CustSubAcntCode).HasColumnName("CUST_SUB_ACNT_CODE").HasMaxLength(10);
            entity.Property(e => e.CustDesc).HasColumnName("CUST_DESC").HasMaxLength(50);
            entity.Property(e => e.CustCsCode).HasColumnName("CUST_CS_CODE").HasMaxLength(5);
            entity.Property(e => e.CustContact).HasColumnName("CUST_CONTACT").HasMaxLength(15);
            entity.Property(e => e.CustPhone).HasColumnName("CUST_PHONE").HasMaxLength(15);
            entity.Property(e => e.CustTelexFax).HasColumnName("CUST_TELEX_FAX").HasMaxLength(15);
            entity.Property(e => e.CustEmailid).HasColumnName("CUST_EMAILID").HasMaxLength(150);
            entity.Property(e => e.CustWebsite).HasColumnName("CUST_WEBSITE").HasMaxLength(30);
            entity.Property(e => e.CustInvAdd1).HasColumnName("CUST_INV_ADD_1").HasMaxLength(50);
            entity.Property(e => e.CustInvAdd2).HasColumnName("CUST_INV_ADD_2").HasMaxLength(30);
            entity.Property(e => e.CustInvAdd3).HasColumnName("CUST_INV_ADD_3").HasMaxLength(30);
            entity.Property(e => e.CustCouCode).HasColumnName("CUST_COU_CODE").HasMaxLength(5);
            entity.Property(e => e.CustCitCode).HasColumnName("CUST_CIT_CODE").HasMaxLength(5);
            entity.Property(e => e.CustAreCode).HasColumnName("CUST_ARE_CODE").HasMaxLength(5);
            entity.Property(e => e.CustDelAdd1).HasColumnName("CUST_DEL_ADD_1").HasMaxLength(50);
            entity.Property(e => e.CustDelAdd2).HasColumnName("CUST_DEL_ADD_2").HasMaxLength(30);
            entity.Property(e => e.CustDelAdd3).HasColumnName("CUST_DEL_ADD_3").HasMaxLength(30);
            entity.Property(e => e.CustDelCouCode).HasColumnName("CUST_DEL_COU_CODE").HasMaxLength(5);
            entity.Property(e => e.CustDelCitCode).HasColumnName("CUST_DEL_CIT_CODE").HasMaxLength(5);
            entity.Property(e => e.CustDelAreCode).HasColumnName("CUST_DEL_ARE_CODE").HasMaxLength(5);
            entity.Property(e => e.CustBldgName).HasColumnName("CUST_BLDG_NAME").HasMaxLength(2000);
            entity.Property(e => e.CustFlatNo).HasColumnName("CUST_FLAT_NO").HasMaxLength(15);
            entity.Property(e => e.CustSatYn).HasColumnName("CUST_SAT_YN").HasMaxLength(1);
            entity.Property(e => e.CustSunYn).HasColumnName("CUST_SUN_YN").HasMaxLength(1);
            entity.Property(e => e.CustMonYn).HasColumnName("CUST_MON_YN").HasMaxLength(1);
            entity.Property(e => e.CustTueYn).HasColumnName("CUST_TUE_YN").HasMaxLength(1);
            entity.Property(e => e.CustWedYn).HasColumnName("CUST_WED_YN").HasMaxLength(1);
            entity.Property(e => e.CustThuYn).HasColumnName("CUST_THU_YN").HasMaxLength(1);
            entity.Property(e => e.CustFriYn).HasColumnName("CUST_FRI_YN").HasMaxLength(1);
            entity.Property(e => e.CustRouteCode).HasColumnName("CUST_ROUTE_CODE").HasMaxLength(15);
            entity.Property(e => e.CustSmCode).HasColumnName("CUST_SM_CODE").HasMaxLength(10);
            entity.Property(e => e.CustVatNo).HasColumnName("CUST_VAT_NO").HasMaxLength(100);
            entity.Property(e => e.CustTradeLicenceNo).HasColumnName("CUST_TRADE_LICENCE_NO").HasMaxLength(20);
            entity.Property(e => e.CustCheckReqYn).HasColumnName("CUST_CHECK_REQ_YN").HasMaxLength(1);
            entity.Property(e => e.CustCreditControlYn).HasColumnName("CUST_CREDIT_CONTROL_YN").HasMaxLength(1);
            entity.Property(e => e.CustRegularYn).HasColumnName("CUST_REGULAR_YN").HasMaxLength(1);
            entity.Property(e => e.CustCompCode).HasColumnName("CUST_COMP_CODE").HasMaxLength(6);
            entity.Property(e => e.CustRemarks).HasColumnName("CUST_REMARKS").HasMaxLength(500);
            entity.Property(e => e.CustFrzFlag).HasColumnName("CUST_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.CustCrUid).HasColumnName("CUST_CR_UID").HasMaxLength(10);
            entity.Property(e => e.CustUpdUid).HasColumnName("CUST_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.CustTradeLicenseExpDt).HasColumnName("CUST_TRADE_LICENSE_EXP_DT");
            entity.Property(e => e.CustBday).HasColumnName("CUST_BDAY");
            entity.Property(e => e.CustCrDt).HasColumnName("CUST_CR_DT");
            entity.Property(e => e.CustUpdDt).HasColumnName("CUST_UPD_DT");
            entity.Property(e => e.CustExpMth).HasColumnName("CUST_EXP_MTH");
            // CUST_SYS_ID (identity) and CUST_ROW_VER intentionally unmapped.
        });

        builder.Entity<OmCustComp>(entity =>
        {
            entity.ToTable("OM_CUST_COMP");
            entity.HasKey(e => new { e.CcoCustCode, e.CcoCompCode });
            entity.Property(e => e.CcoCustCode).HasColumnName("CCO_CUST_CODE").HasMaxLength(6);
            entity.Property(e => e.CcoCompCode).HasColumnName("CCO_COMP_CODE").HasMaxLength(3);
            entity.Property(e => e.CcoCreditLimit).HasColumnName("CCO_CREDIT_LIMIT");
            entity.Property(e => e.CcoCreditUsed).HasColumnName("CCO_CREDIT_USED");
            entity.Property(e => e.CcoFrzFlag).HasColumnName("CCO_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.CcoCrUid).HasColumnName("CCO_CR_UID").HasMaxLength(10);
            entity.Property(e => e.CcoCrDt).HasColumnName("CCO_CR_DT");
            entity.Property(e => e.CcoUpdUid).HasColumnName("CCO_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.CcoUpdDt).HasColumnName("CCO_UPD_DT");
            // CCO_SYS_ID is NOT NULL with no default — supplied by a DB trigger/sequence,
            // so it is left unmapped and must be set server-side if inserts fail.
        });

        builder.Entity<OsStkLedger>(entity =>
        {
            entity.ToTable("OS_STK_LEDGER");
            entity.HasKey(e => e.SlSysId);
            entity.Property(e => e.SlSysId).HasColumnName("SL_SYS_ID");
            entity.Property(e => e.SlCompCode).HasColumnName("SL_COMP_CODE").HasMaxLength(3).IsRequired();
            entity.Property(e => e.SlTxnCode).HasColumnName("SL_TXN_CODE").HasMaxLength(3).IsRequired();
            entity.Property(e => e.SlNo).HasColumnName("SL_NO").IsRequired();
            entity.Property(e => e.SlDt).HasColumnName("SL_DT").IsRequired();
            entity.Property(e => e.SlLocnCode).HasColumnName("SL_LOCN_CODE").HasMaxLength(4).IsRequired();
            entity.Property(e => e.SlHSysId).HasColumnName("SL_H_SYS_ID").IsRequired();
            entity.Property(e => e.SlRef).HasColumnName("SL_REF").HasMaxLength(100);
            entity.Property(e => e.SlHead1).HasColumnName("SL_HEAD_1").HasMaxLength(15);
            entity.Property(e => e.SlHead2).HasColumnName("SL_HEAD_2").HasMaxLength(15);
            entity.Property(e => e.SlHead3).HasColumnName("SL_HEAD_3").HasMaxLength(15);
            entity.Property(e => e.SlHead4).HasColumnName("SL_HEAD_4").HasMaxLength(15);
            entity.Property(e => e.SlHead5).HasColumnName("SL_HEAD_5").HasMaxLength(15);
            entity.Property(e => e.SlRcvdIssd).HasColumnName("SL_RCVD_ISSD").HasMaxLength(1).IsRequired();
            entity.Property(e => e.SlISysId).HasColumnName("SL_I_SYS_ID").IsRequired();
            entity.Property(e => e.SlItemCode).HasColumnName("SL_ITEM_CODE").HasMaxLength(20).IsRequired();
            entity.Property(e => e.SlUomCode).HasColumnName("SL_UOM_CODE").HasMaxLength(3);
            entity.Property(e => e.SlQty).HasColumnName("SL_QTY");
            entity.Property(e => e.SlQtyLs).HasColumnName("SL_QTY_LS");
            entity.Property(e => e.SlQtyLu).HasColumnName("SL_QTY_LU");
            entity.Property(e => e.SlWacBu).HasColumnName("SL_WAC_BU").HasPrecision(18, 7);
            entity.Property(e => e.SlValBu).HasColumnName("SL_VAL_BU").HasPrecision(14, 3);
            entity.Property(e => e.SlConsQtyBu).HasColumnName("SL_CONS_QTY_BU");
            entity.Property(e => e.SlConsVal).HasColumnName("SL_CONS_VAL").HasPrecision(14, 3);
            entity.Property(e => e.SlThTranCode).HasColumnName("SL_TH_TRAN_CODE").HasMaxLength(3);
            entity.Property(e => e.SlThDocNo).HasColumnName("SL_TH_DOC_NO");
            entity.Property(e => e.SlThDocDt).HasColumnName("SL_TH_DOC_DT");
            entity.Property(e => e.SlStatus).HasColumnName("SL_STATUS");
            entity.Property(e => e.SlConfDt).HasColumnName("SL_CONF_DT").IsRequired();
        });

        builder.Entity<FmExchangeRate>(entity =>
        {
            // DDL declares no PK — HasNoKey since we only need read-side lookups.
            entity.HasNoKey().ToTable("FM_EXCHANGE_RATE");
            entity.Property(e => e.CerCurrCode).HasColumnName("CER_CURR_CODE").HasMaxLength(3);
            entity.Property(e => e.CerEffFrmDt).HasColumnName("CER_EFF_FRM_DT");
            entity.Property(e => e.CerEffToDt).HasColumnName("CER_EFF_TO_DT");
            entity.Property(e => e.CerBuyExgeRate).HasColumnName("CER_BUY_EXGE_RATE").HasPrecision(12, 8);
            entity.Property(e => e.CerSellExgeRate).HasColumnName("CER_SELL_EXGE_RATE").HasPrecision(12, 8);
            entity.Property(e => e.CerCrUid).HasColumnName("CER_CR_UID").HasMaxLength(10);
            entity.Property(e => e.CerCrDt).HasColumnName("CER_CR_DT");
            entity.Property(e => e.CerUpdUid).HasColumnName("CER_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.CerUpdDt).HasColumnName("CER_UPD_DT");
        });

        builder.Entity<OmCustCreditDiv>(entity =>
        {
            // Unique constraint on (CD_COMP_CODE, CD_CUST_CODE, CD_DIVN_CODE),
            // but CD_DIVN_CODE is nullable — HasNoKey since EF composite keys
            // cannot include a nullable column. Sufficient for LINQ where/delete.
            entity.HasNoKey().ToTable("OM_CUST_CREDIT_DIV");
            entity.Property(e => e.CdCompCode).HasColumnName("CD_COMP_CODE").HasMaxLength(3).IsRequired();
            entity.Property(e => e.CdCustCode).HasColumnName("CD_CUST_CODE").HasMaxLength(30).IsRequired();
            entity.Property(e => e.CdDivnCode).HasColumnName("CD_DIVN_CODE").HasMaxLength(6);
            entity.Property(e => e.CdTotalCredit).HasColumnName("CD_TOTAL_CREDIT");
            entity.Property(e => e.CdInvoiceCredit).HasColumnName("CD_INVOICE_CREDIT");
            entity.Property(e => e.CdCreditUsed).HasColumnName("CD_CREDIT_USED");
            entity.Property(e => e.CdDiscVal).HasColumnName("CD_DISC_VAL");
            entity.Property(e => e.CdCrUid).HasColumnName("CD_CR_UID").HasMaxLength(10);
            entity.Property(e => e.CdCrDt).HasColumnName("CD_CR_DT");
            entity.Property(e => e.CdUpdUid).HasColumnName("CD_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.CdUpdDt).HasColumnName("CD_UPD_DT");
        });

        builder.Entity<OmCustCompDivn>(entity =>
        {
            entity.ToTable("OM_CUST_COMP_DIVN");
            entity.HasKey(e => new { e.CcdoCompCode, e.CcdoCustCode, e.CcdoDivnCode });
            entity.Property(e => e.CcdoCompCode).HasColumnName("CCDO_COMP_CODE").HasMaxLength(3).IsRequired();
            entity.Property(e => e.CcdoCustCode).HasColumnName("CCDO_CUST_CODE").HasMaxLength(6).IsRequired();
            entity.Property(e => e.CcdoDivnCode).HasColumnName("CCDO_DIVN_CODE").HasMaxLength(6).IsRequired();
            entity.Property(e => e.CcdoSmCode).HasColumnName("CCDO_SM_CODE").HasMaxLength(5).IsRequired();
            entity.Property(e => e.CcdoPlCode).HasColumnName("CCDO_PL_CODE").HasMaxLength(6);
            entity.Property(e => e.CcdoPlSearchLvl).HasColumnName("CCDO_PL_SEARCH_LVL").IsRequired();
            entity.Property(e => e.CcdoCsCode).HasColumnName("CCDO_CS_CODE").HasMaxLength(5);
            entity.Property(e => e.CcdoScsCode).HasColumnName("CCDO_SCS_CODE").HasMaxLength(5);
            entity.Property(e => e.CcdoTypCode).HasColumnName("CCDO_TYP_CODE").HasMaxLength(5);
            entity.Property(e => e.CcdoPayType).HasColumnName("CCDO_PAY_TYPE").HasMaxLength(5);
            entity.Property(e => e.CcdoExpMth).HasColumnName("CCDO_EXP_MTH");
            entity.Property(e => e.CcdoCreditLimit).HasColumnName("CCDO_CREDIT_LIMIT").IsRequired();
            entity.Property(e => e.CcdoCreditLimitInv).HasColumnName("CCDO_CREDIT_LIMIT_INV");
            entity.Property(e => e.CcdoCreditLimitMth).HasColumnName("CCDO_CREDIT_LIMIT_MTH");
            entity.Property(e => e.CcdoCreditUsed).HasColumnName("CCDO_CREDIT_USED");
            entity.Property(e => e.CcdoDiscPercentInv).HasColumnName("CCDO_DISC_PERCENT_INV");
            entity.Property(e => e.CcdoDiscValInv).HasColumnName("CCDO_DISC_VAL_INV");
            entity.Property(e => e.CcdoBlackListedYn).HasColumnName("CCDO_BLACK_LISTED_YN").HasMaxLength(1).IsRequired();
            entity.Property(e => e.CcdoGreyListedYn).HasColumnName("CCDO_GREY_LISTED_YN").HasMaxLength(1).IsRequired();
            entity.Property(e => e.CcdoFrzFlag).HasColumnName("CCDO_FRZ_FLAG").HasMaxLength(1).IsRequired();
            entity.Property(e => e.CcdoCrUid).HasColumnName("CCDO_CR_UID").HasMaxLength(10).IsRequired();
            entity.Property(e => e.CcdoCrDt).HasColumnName("CCDO_CR_DT").IsRequired();
            entity.Property(e => e.CcdoUpdUid).HasColumnName("CCDO_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.CcdoUpdDt).HasColumnName("CCDO_UPD_DT");
            entity.Property(e => e.CcdoRouteCode).HasColumnName("CCDO_ROUTE_CODE").HasMaxLength(10);
            entity.Property(e => e.CcdoRouteSysId).HasColumnName("CCDO_ROUTE_SYS_ID");
            entity.Property(e => e.CcdoSeq).HasColumnName("CCDO_SEQ");
        });

        builder.Entity<OmCustPayType>(entity =>
        {
            entity.ToTable("OM_CUST_PAY_TYPE");
            entity.HasKey(e => e.PayTypeCode);
            entity.Property(e => e.PayTypeCode).HasColumnName("PAY_TYPE_CODE").HasMaxLength(6);
            entity.Property(e => e.PayTypeName).HasColumnName("PAY_TYPE_NAME").HasMaxLength(30);
            entity.Property(e => e.PayTypeDescription).HasColumnName("PAY_TYPE_DESCRIPTION").HasMaxLength(50);
            entity.Property(e => e.PayTypeFrzFlg).HasColumnName("PAY_TYPE_FRZ_FLG").HasMaxLength(1).IsRequired();
            entity.Property(e => e.PayTypeCrUid).HasColumnName("PAY_TYPE_CR_UID").HasMaxLength(10);
            entity.Property(e => e.PayTypeCrDt).HasColumnName("PAY_TYPE_CR_DT");
            entity.Property(e => e.PayTypeUpdUid).HasColumnName("PAY_TYPE_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.PayTypeUpdDt).HasColumnName("PAY_TYPE_UPD_DT");
        });

        builder.Entity<OmCustPaymentTerm>(entity =>
        {
            entity.ToTable("OM_CUST_PAYMENT_TERM");
            entity.HasKey(e => e.CptSysId);
            entity.Property(e => e.CptSysId).HasColumnName("CPT_SYS_ID").ValueGeneratedNever();
            entity.Property(e => e.CptCustCode).HasColumnName("CPT_CUST_CODE").HasMaxLength(10).IsRequired();
            entity.Property(e => e.CptCompCode).HasColumnName("CPT_COMP_CODE").HasMaxLength(3);
            entity.Property(e => e.CptDivnCode).HasColumnName("CPT_DIVN_CODE").HasMaxLength(6);
            entity.Property(e => e.CptTermCode).HasColumnName("CPT_TERM_CODE").HasMaxLength(5).IsRequired();
            entity.Property(e => e.CptFrzFlag).HasColumnName("CPT_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.CptCrDt).HasColumnName("CPT_CR_DT");
            entity.Property(e => e.CptCrUid).HasColumnName("CPT_CR_UID").HasMaxLength(10);
            entity.Property(e => e.CptUpdUid).HasColumnName("CPT_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.CptUpdDt).HasColumnName("CPT_UPD_DT");
        });

        builder.Entity<OmPriceList>(entity =>
        {
            entity.ToTable("OM_PRICE_LIST");
            entity.HasKey(e => new { e.PlCompCode, e.PlCode });
            entity.Property(e => e.PlCompCode).HasColumnName("PL_COMP_CODE").HasMaxLength(3).IsRequired();
            entity.Property(e => e.PlCode).HasColumnName("PL_CODE").HasMaxLength(6).IsRequired();
            entity.Property(e => e.PlCustPlNum).HasColumnName("PL_CUST_PL_NUM").IsRequired();
            entity.Property(e => e.PlName).HasColumnName("PL_NAME").HasMaxLength(30);
            entity.Property(e => e.PlShortName).HasColumnName("PL_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.PlCurrCode).HasColumnName("PL_CURR_CODE").HasMaxLength(3).IsRequired();
            entity.Property(e => e.PlProfitPerc).HasColumnName("PL_PROFIT_PERC").IsRequired();
            entity.Property(e => e.PlMinProfitPerc).HasColumnName("PL_MIN_PROFIT_PERC").IsRequired();
            entity.Property(e => e.PlCopyPlCode).HasColumnName("PL_COPY_PL_CODE").HasMaxLength(6);
            entity.Property(e => e.PlCopyCalcFlag).HasColumnName("PL_COPY_CALC_FLAG").HasMaxLength(1);
            entity.Property(e => e.PlCopyCurrCode).HasColumnName("PL_COPY_CURR_CODE").HasMaxLength(3);
            entity.Property(e => e.PlFrzFlag).HasColumnName("PL_FRZ_FLAG").HasMaxLength(1).IsRequired();
            entity.Property(e => e.PlCrDt).HasColumnName("PL_CR_DT").IsRequired();
            entity.Property(e => e.PlCrUid).HasColumnName("PL_CR_UID").HasMaxLength(10).IsRequired();
            entity.Property(e => e.PlUpdUid).HasColumnName("PL_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.PlUpdDt).HasColumnName("PL_UPD_DT");
        });

        builder.Entity<OmCustCompPriceList>(entity =>
        {
            entity.ToTable("OM_CUST_COMP_PRICE_LIST");
            entity.HasKey(e => e.CcprSysId);
            entity.Property(e => e.CcprSysId).HasColumnName("CCPR_SYS_ID").ValueGeneratedNever();
            entity.Property(e => e.CcprCompCode).HasColumnName("CCPR_COMP_CODE").HasMaxLength(3);
            entity.Property(e => e.CcprCustCode).HasColumnName("CCPR_CUST_CODE").HasMaxLength(6);
            entity.Property(e => e.CcprPlCode).HasColumnName("CCPR_PL_CODE").HasMaxLength(6);
            entity.Property(e => e.CcprFrzFlag).HasColumnName("CCPR_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.CcprCrUid).HasColumnName("CCPR_CR_UID").HasMaxLength(10);
            entity.Property(e => e.CcprCrDt).HasColumnName("CCPR_CR_DT");
            entity.Property(e => e.CcprUpdUid).HasColumnName("CCPR_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.CcprUpdDt).HasColumnName("CCPR_UPD_DT");
        });

        builder.Entity<FmSubCurr>(entity =>
        {
            entity.ToTable("FM_SUB_CURR");
            entity.HasKey(e => e.ScurrSysId);
            entity.Property(e => e.ScurrSysId).HasColumnName("SCURR_SYS_ID").ValueGeneratedNever();
            entity.Property(e => e.ScurrCurrCode).HasColumnName("SCURR_CURR_CODE").HasMaxLength(3);
            entity.Property(e => e.ScurrSubAcntCode).HasColumnName("SCURR_SUB_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.ScurrCrUid).HasColumnName("SCURR_CR_UID").HasMaxLength(10).IsRequired();
            entity.Property(e => e.ScurrCrDt).HasColumnName("SCURR_CR_DT").IsRequired();
            entity.Property(e => e.ScurrUpdUid).HasColumnName("SCURR_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.ScurrUpdDt).HasColumnName("SCURR_UPD_DT");
            entity.Property(e => e.ScurrRowVer).HasColumnName("SCURR_ROW_VER");
            entity.Property(e => e.ScurrFrzFlag).HasColumnName("SCURR_FRZ_FLAG").HasMaxLength(1);
        });

        builder.Entity<OtSoHead>(entity =>
        {
            entity.ToTable("OT_SO_HEAD");
            entity.HasKey(e => e.SohSysId);
            entity.Property(e => e.SohSysId).HasColumnName("SOH_SYS_ID");
            entity.Property(e => e.SohCompCode).HasColumnName("SOH_COMP_CODE").HasMaxLength(3);
            entity.Property(e => e.SohTxnCode).HasColumnName("SOH_TXN_CODE").HasMaxLength(3);
            entity.Property(e => e.SohNo).HasColumnName("SOH_NO");
            entity.Property(e => e.SohDt).HasColumnName("SOH_DT");
            entity.Property(e => e.SohRefFrom).HasColumnName("SOH_REF_FROM").HasMaxLength(5);
            entity.Property(e => e.SohCustCode).HasColumnName("SOH_CUST_CODE").HasMaxLength(6);
            entity.Property(e => e.SohLocnCode).HasColumnName("SOH_LOCN_CODE").HasMaxLength(4);
            entity.Property(e => e.SohCurrCode).HasColumnName("SOH_CURR_CODE").HasMaxLength(3);
            entity.Property(e => e.SohExgeRate).HasColumnName("SOH_EXGE_RATE");
            entity.Property(e => e.SohDelDt).HasColumnName("SOH_DEL_DT");
            entity.Property(e => e.SohSmCode).HasColumnName("SOH_SM_CODE").HasMaxLength(5);
            entity.Property(e => e.SohLpoNo).HasColumnName("SOH_LPO_NO").HasMaxLength(20);
            entity.Property(e => e.SohTermCode).HasColumnName("SOH_TERM_CODE").HasMaxLength(5);
            entity.Property(e => e.SohDiscPerc).HasColumnName("SOH_DISC_PERC");
            entity.Property(e => e.SohFcDiscVal).HasColumnName("SOH_FC_DISC_VAL");
            entity.Property(e => e.SohResAt).HasColumnName("SOH_RES_AT").HasMaxLength(1);
            entity.Property(e => e.SohAprStatus).HasColumnName("SOH_APR_STATUS").HasMaxLength(1);
            entity.Property(e => e.SohDivnCode).HasColumnName("SOH_DIVN_CODE").HasMaxLength(10);
            entity.Property(e => e.SohRemark).HasColumnName("SOH_REMARK").HasMaxLength(200);
            entity.Property(e => e.SohLcNo).HasColumnName("SOH_LC_NO").HasMaxLength(20);
            entity.Property(e => e.SohLpoDt).HasColumnName("SOH_LPO_DT");
            entity.Property(e => e.SohDocTotal).HasColumnName("SOH_DOC_TOTAL");
            entity.Property(e => e.SohLcNetTotal).HasColumnName("SOH_LC_NET_TOTAL");
            entity.Property(e => e.SohLcTaxTotal).HasColumnName("SOH_LC_TAX_TOTAL");
            entity.Property(e => e.SohLcGrossVal).HasColumnName("SOH_LC_GROSS_VAL");
            entity.Property(e => e.SohLcDiscVal).HasColumnName("SOH_LC_DISC_VAL");
            entity.Property(e => e.SohCustName).HasColumnName("SOH_CUST_NAME").HasMaxLength(60);
            entity.Property(e => e.SohCustAdd1).HasColumnName("SOH_CUST_ADD_1").HasMaxLength(30);
            entity.Property(e => e.SohCustAdd2).HasColumnName("SOH_CUST_ADD_2").HasMaxLength(30);
            entity.Property(e => e.SohCustAdd3).HasColumnName("SOH_CUST_ADD_3").HasMaxLength(30);
            entity.Property(e => e.SohCustCouCode).HasColumnName("SOH_CUST_COU_CODE").HasMaxLength(200);
            entity.Property(e => e.SohCustAreCode).HasColumnName("SOH_CUST_ARE_CODE").HasMaxLength(200);
            entity.Property(e => e.SohCustCitCode).HasColumnName("SOH_CUST_CIT_CODE").HasMaxLength(200);
            entity.Property(e => e.SohCustPhonNo).HasColumnName("SOH_CUST_PHON_NO");
            entity.Property(e => e.SohDelAdd1).HasColumnName("SOH_DEL_ADD_1").HasMaxLength(30);
            entity.Property(e => e.SohDelAdd2).HasColumnName("SOH_DEL_ADD_2").HasMaxLength(30);
            entity.Property(e => e.SohDelAdd3).HasColumnName("SOH_DEL_ADD_3").HasMaxLength(30);
            entity.Property(e => e.SohCrDt).HasColumnName("SOH_CR_DT");
            entity.Property(e => e.SohCrUid).HasColumnName("SOH_CR_UID").HasMaxLength(10);
            entity.Property(e => e.SohUpdDt).HasColumnName("SOH_UPD_DT");
            entity.Property(e => e.SohUpdUid).HasColumnName("SOH_UPD_UID").HasMaxLength(10);
        });

        builder.Entity<OtSoItem>(entity =>
        {
            entity.ToTable("OT_SO_ITEM");
            entity.HasKey(e => e.SoiSysId);
            entity.Property(e => e.SoiSysId).HasColumnName("SOI_SYS_ID");
            entity.Property(e => e.SoiSohSysId).HasColumnName("SOI_SOH_SYS_ID");
            entity.Property(e => e.SoiItemCode).HasColumnName("SOI_ITEM_CODE").HasMaxLength(20);
            entity.Property(e => e.SoiUomCode).HasColumnName("SOI_UOM_CODE").HasMaxLength(3);
            entity.Property(e => e.SoiQty).HasColumnName("SOI_QTY");
            entity.Property(e => e.SoiQtyLs).HasColumnName("SOI_QTY_LS");
            entity.Property(e => e.SoiQtyBu).HasColumnName("SOI_QTY_BU");
            entity.Property(e => e.SoiRate).HasColumnName("SOI_RATE");
            entity.Property(e => e.SoiDiscPerc).HasColumnName("SOI_DISC_PERC");
            entity.Property(e => e.SoiFcDiscVal).HasColumnName("SOI_FC_DISC_VAL");
            entity.Property(e => e.SoiFcVal).HasColumnName("SOI_FC_VAL");
            entity.Property(e => e.SoiResvQty).HasColumnName("SOI_RESV_QTY");
            entity.Property(e => e.SoiResvQtyLs).HasColumnName("SOI_RESV_QTY_LS");
            entity.Property(e => e.SoiResvQtyBu).HasColumnName("SOI_RESV_QTY_BU");
            entity.Property(e => e.SoiResvUtilQtyBu).HasColumnName("SOI_RESV_UTIL_QTY_BU");
            entity.Property(e => e.SoiDniQtyBu).HasColumnName("SOI_DNI_QTY_BU");
            entity.Property(e => e.SoiInviQtyBu).HasColumnName("SOI_INVI_QTY_BU");
            entity.Property(e => e.SoiInviDnQtyBu).HasColumnName("SOI_INVI_DN_QTY_BU");
            entity.Property(e => e.SoiDniInvQtyBu).HasColumnName("SOI_DNI_INV_QTY_BU");
            entity.Property(e => e.SoiItemDesc1).HasColumnName("SOI_ITEM_DESC_1").HasMaxLength(60);
            entity.Property(e => e.SoiItemDesc2).HasColumnName("SOI_ITEM_DESC_2").HasMaxLength(60);
            entity.Property(e => e.SoiFocFlag).HasColumnName("SOI_FOC_FLAG").HasMaxLength(1);
            entity.Property(e => e.SoiSlNo).HasColumnName("SOI_SL_NO");
            entity.Property(e => e.SoiRemarks).HasColumnName("SOI_REMARKS").HasMaxLength(200);
            entity.Property(e => e.SoiCrDt).HasColumnName("SOI_CR_DT");
            entity.Property(e => e.SoiCrUid).HasColumnName("SOI_CR_UID").HasMaxLength(10);
            entity.Property(e => e.SoiUpdDt).HasColumnName("SOI_UPD_DT");
            entity.Property(e => e.SoiUpdUid).HasColumnName("SOI_UPD_UID").HasMaxLength(10);
        });

        builder.Entity<OtInvoiceHead>(entity =>
        {
            entity.ToTable("OT_INVOICE_HEAD");
            entity.HasKey(e => e.InvhSysId);
            // INVH_SYS_ID is taken from SEQ_OT_INVOICE_HEAD.NEXTVAL in application code
            // (see InvoiceController.Create) — no DB trigger. EF must treat it as a plain
            // value and insert exactly what we set. Works on every DB that has the sequence.
            entity.Property(e => e.InvhSysId).HasColumnName("INVH_SYS_ID").ValueGeneratedNever();
            entity.Property(e => e.InvhCompCode).HasColumnName("INVH_COMP_CODE").HasMaxLength(3);
            entity.Property(e => e.InvhDivnCode).HasColumnName("INVH_DIVN_CODE").HasMaxLength(6);
            entity.Property(e => e.InvhTxnCode).HasColumnName("INVH_TXN_CODE").HasMaxLength(3);
            entity.Property(e => e.InvhNo).HasColumnName("INVH_NO");
            entity.Property(e => e.InvhDt).HasColumnName("INVH_DT");
            entity.Property(e => e.InvhAcntYearMth).HasColumnName("INVH_ACNT_YEAR_MTH");
            entity.Property(e => e.InvhRefFrom).HasColumnName("INVH_REF_FROM").HasMaxLength(5);
            entity.Property(e => e.InvhRefTxnCode).HasColumnName("INVH_REF_TXN_CODE").HasMaxLength(3);
            entity.Property(e => e.InvhRefNo).HasColumnName("INVH_REF_NO");
            entity.Property(e => e.InvhLocnCode).HasColumnName("INVH_LOCN_CODE").HasMaxLength(4);
            entity.Property(e => e.InvhDelLocnCode).HasColumnName("INVH_DEL_LOCN_CODE").HasMaxLength(4);
            entity.Property(e => e.InvhSmCode).HasColumnName("INVH_SM_CODE").HasMaxLength(5);
            entity.Property(e => e.InvhCustCode).HasColumnName("INVH_CUST_CODE").HasMaxLength(6);
            entity.Property(e => e.InvhType).HasColumnName("INVH_TYPE").HasMaxLength(2);
            entity.Property(e => e.InvhTermCode).HasColumnName("INVH_TERM_CODE").HasMaxLength(5);
            entity.Property(e => e.InvhCurrCode).HasColumnName("INVH_CURR_CODE").HasMaxLength(3);
            entity.Property(e => e.InvhExgeRate).HasColumnName("INVH_EXGE_RATE");
            entity.Property(e => e.InvhDiscPerc).HasColumnName("INVH_DISC_PERC");
            entity.Property(e => e.InvhFcDiscVal).HasColumnName("INVH_FC_DISC_VAL");
            entity.Property(e => e.InvhDntofollowFlag).HasColumnName("INVH_DNTOFOLLOW_FLAG").HasMaxLength(1);
            entity.Property(e => e.InvhAprStatus).HasColumnName("INVH_APR_STATUS").HasMaxLength(1);
            entity.Property(e => e.InvhStatus).HasColumnName("INVH_STATUS");
            entity.Property(e => e.InvhPrintStatus).HasColumnName("INVH_PRINT_STATUS");
            entity.Property(e => e.InvhCinFlag).HasColumnName("INVH_CIN_FLAG").HasMaxLength(1);
            entity.Property(e => e.InvhLpoNo).HasColumnName("INVH_LPO_NO").HasMaxLength(20);
            entity.Property(e => e.InvhLpoDt).HasColumnName("INVH_LPO_DT");
            entity.Property(e => e.InvhDelDt).HasColumnName("INVH_DEL_DT");
            entity.Property(e => e.InvhRemark).HasColumnName("INVH_REMARK").HasMaxLength(200);
            entity.Property(e => e.InvhCustName).HasColumnName("INVH_CUST_NAME").HasMaxLength(60);
            entity.Property(e => e.InvhCustPhone).HasColumnName("INVH_CUST_PHONE").HasMaxLength(15);
            entity.Property(e => e.InvhDeptCode).HasColumnName("INVH_DEPT_CODE").HasMaxLength(6);
            entity.Property(e => e.InvhCustAdd1).HasColumnName("INVH_CUST_ADD_1").HasMaxLength(30);
            entity.Property(e => e.InvhCustAdd2).HasColumnName("INVH_CUST_ADD_2").HasMaxLength(30);
            entity.Property(e => e.InvhCustAdd3).HasColumnName("INVH_CUST_ADD_3").HasMaxLength(30);
            entity.Property(e => e.InvhCustCouCode).HasColumnName("INVH_CUST_COU_CODE").HasMaxLength(5);
            entity.Property(e => e.InvhCustCitCode).HasColumnName("INVH_CUST_CIT_CODE").HasMaxLength(5);
            entity.Property(e => e.InvhCustAreCode).HasColumnName("INVH_CUST_ARE_CODE").HasMaxLength(5);
            entity.Property(e => e.InvhDelCustName).HasColumnName("INVH_DEL_CUST_NAME").HasMaxLength(60);
            entity.Property(e => e.InvhDelAdd1).HasColumnName("INVH_DEL_ADD_1").HasMaxLength(30);
            entity.Property(e => e.InvhDelAdd2).HasColumnName("INVH_DEL_ADD_2").HasMaxLength(30);
            entity.Property(e => e.InvhDelAdd3).HasColumnName("INVH_DEL_ADD_3").HasMaxLength(30);
            entity.Property(e => e.InvhDelCouCode).HasColumnName("INVH_DEL_COU_CODE").HasMaxLength(5);
            entity.Property(e => e.InvhDelCitCode).HasColumnName("INVH_DEL_CIT_CODE").HasMaxLength(5);
            entity.Property(e => e.InvhDelAreCode).HasColumnName("INVH_DEL_ARE_CODE").HasMaxLength(5);
            entity.Property(e => e.InvhDocTotal).HasColumnName("INVH_DOC_TOTAL");
            entity.Property(e => e.InvhTotTax).HasColumnName("INVH_TOT_TAX");
            entity.Property(e => e.InvhTotIncTax).HasColumnName("INVH_TOT_INC_TAX");
            entity.Property(e => e.InvhRoundOff).HasColumnName("INVH_ROUND_OFF");
            entity.Property(e => e.InvhRoundOffYn).HasColumnName("INVH_ROUND_OFF_YN").HasMaxLength(1);
            entity.Property(e => e.InvhCrDt).HasColumnName("INVH_CR_DT");
            entity.Property(e => e.InvhCrUid).HasColumnName("INVH_CR_UID").HasMaxLength(10);
            entity.Property(e => e.InvhUpdDt).HasColumnName("INVH_UPD_DT");
            entity.Property(e => e.InvhUpdUid).HasColumnName("INVH_UPD_UID").HasMaxLength(10);
        });

        builder.Entity<OtInvoiceItem>(entity =>
        {
            entity.ToTable("OT_INVOICE_ITEM");
            entity.HasKey(e => e.InviSysId);
            entity.Property(e => e.InviSysId).HasColumnName("INVI_SYS_ID");
            entity.Property(e => e.InviInvhSysId).HasColumnName("INVI_INVH_SYS_ID");
            entity.Property(e => e.InviItemCode).HasColumnName("INVI_ITEM_CODE").HasMaxLength(20);
            entity.Property(e => e.InviUomCode).HasColumnName("INVI_UOM_CODE").HasMaxLength(3);
            entity.Property(e => e.InviQty).HasColumnName("INVI_QTY");
            entity.Property(e => e.InviQtyLs).HasColumnName("INVI_QTY_LS");
            entity.Property(e => e.InviQtyBu).HasColumnName("INVI_QTY_BU");
            entity.Property(e => e.InviResvUtilQtyBu).HasColumnName("INVI_RESV_UTIL_QTY_BU");
            entity.Property(e => e.InviRate).HasColumnName("INVI_RATE");
            entity.Property(e => e.InviDiscPerc).HasColumnName("INVI_DISC_PERC");
            entity.Property(e => e.InviFcDiscVal).HasColumnName("INVI_FC_DISC_VAL");
            entity.Property(e => e.InviFcVal).HasColumnName("INVI_FC_VAL");
            entity.Property(e => e.InviFocFlag).HasColumnName("INVI_FOC_FLAG").HasMaxLength(1);
            entity.Property(e => e.InviDniQtyBu).HasColumnName("INVI_DNI_QTY_BU");
            entity.Property(e => e.InviCsriQtyBu).HasColumnName("INVI_CSRI_QTY_BU");
            entity.Property(e => e.InviUpdStkFlag).HasColumnName("INVI_UPD_STK_FLAG").HasMaxLength(1);
            entity.Property(e => e.InviItemDesc1).HasColumnName("INVI_ITEM_DESC_1").HasMaxLength(100);
            entity.Property(e => e.InviItemDesc2).HasColumnName("INVI_ITEM_DESC_2").HasMaxLength(100);
            entity.Property(e => e.InviFocVal).HasColumnName("INVI_FOC_VAL");
            entity.Property(e => e.InviFocRate).HasColumnName("INVI_FOC_RATE");
            entity.Property(e => e.InviTaxCode).HasColumnName("INVI_TAX_CODE").HasMaxLength(20);
            entity.Property(e => e.InviFcTaxVal).HasColumnName("INVI_FC_TAX_VAL");
            entity.Property(e => e.InviLcTaxVal).HasColumnName("INVI_LC_TAX_VAL");
            entity.Property(e => e.InviFcValIncTax).HasColumnName("INVI_FC_VAL_INC_TAX");
            entity.Property(e => e.InviSlNo).HasColumnName("INVI_SL_NO");
            entity.Property(e => e.InviRemarks).HasColumnName("INVI_REMARKS").HasMaxLength(250);
            entity.Property(e => e.InviSoiSysId).HasColumnName("INVI_SOI_SYS_ID");
            // Denormalized-from-header columns. Legacy trigger OT_INV_ITEM_UPD_LOCDT_TRG01
            // populates these on insert/update; the app now stamps them explicitly in
            // BuildLinesAsync so trigger-less DBs stay valid.
            entity.Property(e => e.InviCompCode).HasColumnName("INVI_COMP_CODE").HasMaxLength(3);
            entity.Property(e => e.InviLocnCode).HasColumnName("INVI_LOCN_CODE").HasMaxLength(10);
            entity.Property(e => e.InviDt).HasColumnName("INVI_DT");
            entity.Property(e => e.InviCrDt).HasColumnName("INVI_CR_DT");
            entity.Property(e => e.InviCrUid).HasColumnName("INVI_CR_UID").HasMaxLength(10);
            entity.Property(e => e.InviUpdDt).HasColumnName("INVI_UPD_DT");
            entity.Property(e => e.InviUpdUid).HasColumnName("INVI_UPD_UID").HasMaxLength(10);
        });

        builder.Entity<OtInvoiceTax>(entity =>
        {
            entity.ToTable("OT_INVOICE_TAX");
            entity.HasKey(e => e.InvxSysId);
            entity.Property(e => e.InvxSysId).HasColumnName("INVX_SYS_ID");
            entity.Property(e => e.InvxType).HasColumnName("INVX_TYPE").HasMaxLength(1);
            entity.Property(e => e.InvxInvhSysId).HasColumnName("INVX_INVH_SYS_ID");
            entity.Property(e => e.InvxInviSysId).HasColumnName("INVX_INVI_SYS_ID");
            entity.Property(e => e.InvxTaxCode).HasColumnName("INVX_TAX_CODE").HasMaxLength(5);
            entity.Property(e => e.InvxTaxPerc).HasColumnName("INVX_TAX_PERC");
            entity.Property(e => e.InvxTaxVal).HasColumnName("INVX_TAX_VAL");
            entity.Property(e => e.InvxTaxAfterDisc).HasColumnName("INVX_TAX_AFTER_DISC").HasMaxLength(1);
            entity.Property(e => e.InvxLcVal).HasColumnName("INVX_LC_VAL");
            entity.Property(e => e.InvxMainAcntCode).HasColumnName("INVX_MAIN_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.InvxSubAcntCode).HasColumnName("INVX_SUB_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.InvxDivnCode).HasColumnName("INVX_DIVN_CODE").HasMaxLength(6);
            entity.Property(e => e.InvxDeptCode).HasColumnName("INVX_DEPT_CODE").HasMaxLength(6);
            entity.Property(e => e.InvxTaxableAmt).HasColumnName("INVX_TAXABLE_AMT");
            entity.Property(e => e.InvxRevYn).HasColumnName("INVX_REV_YN").HasMaxLength(1);
            entity.Property(e => e.InvxCrDt).HasColumnName("INVX_CR_DT");
            entity.Property(e => e.InvxCrUid).HasColumnName("INVX_CR_UID").HasMaxLength(10);
            entity.Property(e => e.InvxUpdDt).HasColumnName("INVX_UPD_DT");
            entity.Property(e => e.InvxUpdUid).HasColumnName("INVX_UPD_UID").HasMaxLength(10);
        });

        // ── Sales Return (OT_CUST_SALE_RET_*) — SARTN transaction. Sibling of the
        // Invoice module; header keys allocated from SEQ_OT_CUST_SALE_RET_HEAD in
        // application code (ValueGeneratedNever), same convention as OtInvoiceHead.
        builder.Entity<OtCustSaleRetHead>(entity =>
        {
            entity.ToTable("OT_CUST_SALE_RET_HEAD");
            entity.HasKey(e => e.CsrhSysId);
            entity.Property(e => e.CsrhSysId).HasColumnName("CSRH_SYS_ID").ValueGeneratedNever();
            entity.Property(e => e.CsrhCompCode).HasColumnName("CSRH_COMP_CODE").HasMaxLength(3);
            entity.Property(e => e.CsrhDivnCode).HasColumnName("CSRH_DIVN_CODE").HasMaxLength(6);
            entity.Property(e => e.CsrhTxnCode).HasColumnName("CSRH_TXN_CODE").HasMaxLength(3);
            entity.Property(e => e.CsrhNo).HasColumnName("CSRH_NO");
            entity.Property(e => e.CsrhDt).HasColumnName("CSRH_DT");
            entity.Property(e => e.CsrhAcntYearMth).HasColumnName("CSRH_ACNT_YEAR_MTH");
            entity.Property(e => e.CsrhRefFrom).HasColumnName("CSRH_REF_FROM").HasMaxLength(5);
            entity.Property(e => e.CsrhRefTxnCode).HasColumnName("CSRH_REF_TXN_CODE").HasMaxLength(3);
            entity.Property(e => e.CsrhRefNo).HasColumnName("CSRH_REF_NO");
            entity.Property(e => e.CsrhRefSysId).HasColumnName("CSRH_REF_SYS_ID");
            entity.Property(e => e.CsrhLocnCode).HasColumnName("CSRH_LOCN_CODE").HasMaxLength(4);
            entity.Property(e => e.CsrhDelLocnCode).HasColumnName("CSRH_DEL_LOCN_CODE").HasMaxLength(4);
            entity.Property(e => e.CsrhCustCode).HasColumnName("CSRH_CUST_CODE").HasMaxLength(6);
            entity.Property(e => e.CsrhCurrCode).HasColumnName("CSRH_CURR_CODE").HasMaxLength(3);
            entity.Property(e => e.CsrhExgeRate).HasColumnName("CSRH_EXGE_RATE");
            entity.Property(e => e.CsrhDiscPerc).HasColumnName("CSRH_DISC_PERC");
            entity.Property(e => e.CsrhFcDiscVal).HasColumnName("CSRH_FC_DISC_VAL");
            entity.Property(e => e.CsrhSmCode).HasColumnName("CSRH_SM_CODE").HasMaxLength(5);
            entity.Property(e => e.CsrhRemark).HasColumnName("CSRH_REMARK").HasMaxLength(200);
            entity.Property(e => e.CsrhStatus).HasColumnName("CSRH_STATUS");
            entity.Property(e => e.CsrhCosFinStatus).HasColumnName("CSRH_COS_FIN_STATUS");
            entity.Property(e => e.CsrhPrintStatus).HasColumnName("CSRH_PRINT_STATUS");
            entity.Property(e => e.CsrhAprStatus).HasColumnName("CSRH_APR_STATUS").HasMaxLength(1);
            entity.Property(e => e.CsrhThTranCode).HasColumnName("CSRH_TH_TRAN_CODE").HasMaxLength(3);
            entity.Property(e => e.CsrhThDocNo).HasColumnName("CSRH_TH_DOC_NO");
            entity.Property(e => e.CsrhThDocDt).HasColumnName("CSRH_TH_DOC_DT");
            entity.Property(e => e.CsrhCosThTranCode).HasColumnName("CSRH_COS_TH_TRAN_CODE").HasMaxLength(3);
            entity.Property(e => e.CsrhCosThDocNo).HasColumnName("CSRH_COS_TH_DOC_NO");
            entity.Property(e => e.CsrhCosThDocDt).HasColumnName("CSRH_COS_TH_DOC_DT");
            entity.Property(e => e.CsrhAnnotation).HasColumnName("CSRH_ANNOTATION").HasMaxLength(2000);
            entity.Property(e => e.CsrhBoeFlag).HasColumnName("CSRH_BOE_FLAG").HasMaxLength(1);
            entity.Property(e => e.CsrhCrDt).HasColumnName("CSRH_CR_DT");
            entity.Property(e => e.CsrhCrUid).HasColumnName("CSRH_CR_UID").HasMaxLength(10);
            entity.Property(e => e.CsrhUpdDt).HasColumnName("CSRH_UPD_DT");
            entity.Property(e => e.CsrhUpdUid).HasColumnName("CSRH_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.CsrhResCode).HasColumnName("CSRH_RES_CODE").HasMaxLength(5);
            entity.Property(e => e.CsrhDocTotal).HasColumnName("CSRH_DOC_TOTAL");
            entity.Property(e => e.CsrhAmdNo).HasColumnName("CSRH_AMD_NO");
            entity.Property(e => e.CsrhCustRef).HasColumnName("CSRH_CUST_REF").HasMaxLength(200);
            entity.Property(e => e.CsrhDevDocYn).HasColumnName("CSRH_DEV_DOC_YN").HasMaxLength(1);
            entity.Property(e => e.CsrhTaxDocNo).HasColumnName("CSRH_TAX_DOC_NO").HasMaxLength(20);
        });

        builder.Entity<OtCustSaleRetItem>(entity =>
        {
            entity.ToTable("OT_CUST_SALE_RET_ITEM");
            entity.HasKey(e => e.CsriSysId);
            entity.Property(e => e.CsriSysId).HasColumnName("CSRI_SYS_ID").ValueGeneratedNever();
            entity.Property(e => e.CsriCsrhSysId).HasColumnName("CSRI_CSRH_SYS_ID");
            entity.Property(e => e.CsriCsrrSysId).HasColumnName("CSRI_CSRR_SYS_ID");
            entity.Property(e => e.CsriDniSysId).HasColumnName("CSRI_DNI_SYS_ID");
            entity.Property(e => e.CsriInviSysId).HasColumnName("CSRI_INVI_SYS_ID");
            entity.Property(e => e.CsriItemCode).HasColumnName("CSRI_ITEM_CODE").HasMaxLength(20);
            entity.Property(e => e.CsriUomCode).HasColumnName("CSRI_UOM_CODE").HasMaxLength(3);
            entity.Property(e => e.CsriQty).HasColumnName("CSRI_QTY");
            entity.Property(e => e.CsriQtyLs).HasColumnName("CSRI_QTY_LS");
            entity.Property(e => e.CsriQtyBu).HasColumnName("CSRI_QTY_BU");
            entity.Property(e => e.CsriResCode).HasColumnName("CSRI_RES_CODE").HasMaxLength(5);
            entity.Property(e => e.CsriRate).HasColumnName("CSRI_RATE");
            entity.Property(e => e.CsriDiscPerc).HasColumnName("CSRI_DISC_PERC");
            entity.Property(e => e.CsriFcDiscVal).HasColumnName("CSRI_FC_DISC_VAL");
            entity.Property(e => e.CsriFcVal).HasColumnName("CSRI_FC_VAL");
            entity.Property(e => e.CsriItemDesc1).HasColumnName("CSRI_ITEM_DESC_1").HasMaxLength(60);
            entity.Property(e => e.CsriItemDesc2).HasColumnName("CSRI_ITEM_DESC_2").HasMaxLength(60);
            entity.Property(e => e.CsriItemDesc3).HasColumnName("CSRI_ITEM_DESC_3").HasMaxLength(60);
            entity.Property(e => e.CsriLocnCode).HasColumnName("CSRI_LOCN_CODE").HasMaxLength(10);
            entity.Property(e => e.CsriDt).HasColumnName("CSRI_DT");
            entity.Property(e => e.CsriCompCode).HasColumnName("CSRI_COMP_CODE").HasMaxLength(3);
            entity.Property(e => e.CsriBarCode).HasColumnName("CSRI_BAR_CODE").HasMaxLength(200);
            entity.Property(e => e.CsriCrDt).HasColumnName("CSRI_CR_DT");
            entity.Property(e => e.CsriCrUid).HasColumnName("CSRI_CR_UID").HasMaxLength(10);
            entity.Property(e => e.CsriUpdDt).HasColumnName("CSRI_UPD_DT");
            entity.Property(e => e.CsriUpdUid).HasColumnName("CSRI_UPD_UID").HasMaxLength(10);
        });

        builder.Entity<OtCustSaleRetTax>(entity =>
        {
            entity.ToTable("OT_CUST_SALE_RET_TAX");
            entity.HasKey(e => e.CsrxSysId);
            entity.Property(e => e.CsrxSysId).HasColumnName("CSRX_SYS_ID").ValueGeneratedNever();
            entity.Property(e => e.CsrxType).HasColumnName("CSRX_TYPE").HasMaxLength(1);
            entity.Property(e => e.CsrxCsrhSysId).HasColumnName("CSRX_CSRH_SYS_ID");
            entity.Property(e => e.CsrxCsriSysId).HasColumnName("CSRX_CSRI_SYS_ID");
            entity.Property(e => e.CsrxTaxCode).HasColumnName("CSRX_TAX_CODE").HasMaxLength(5);
            entity.Property(e => e.CsrxTaxPerc).HasColumnName("CSRX_TAX_PERC");
            entity.Property(e => e.CsrxTaxVal).HasColumnName("CSRX_TAX_VAL");
            entity.Property(e => e.CsrxTaxAfterDisc).HasColumnName("CSRX_TAX_AFTER_DISC").HasMaxLength(1);
            entity.Property(e => e.CsrxLcVal).HasColumnName("CSRX_LC_VAL");
            entity.Property(e => e.CsrxMainAcntCode).HasColumnName("CSRX_MAIN_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.CsrxSubAcntCode).HasColumnName("CSRX_SUB_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.CsrxDivnCode).HasColumnName("CSRX_DIVN_CODE").HasMaxLength(6);
            entity.Property(e => e.CsrxDeptCode).HasColumnName("CSRX_DEPT_CODE").HasMaxLength(6);
            entity.Property(e => e.CsrxTaxableAmt).HasColumnName("CSRX_TAXABLE_AMT");
            entity.Property(e => e.CsrxRevYn).HasColumnName("CSRX_REV_YN").HasMaxLength(1);
            entity.Property(e => e.CsrxCrDt).HasColumnName("CSRX_CR_DT");
            entity.Property(e => e.CsrxCrUid).HasColumnName("CSRX_CR_UID").HasMaxLength(10);
            entity.Property(e => e.CsrxUpdDt).HasColumnName("CSRX_UPD_DT");
            entity.Property(e => e.CsrxUpdUid).HasColumnName("CSRX_UPD_UID").HasMaxLength(10);
        });

        // ── OT_GR_* — Material Receipt Voucher (menu code MRV). Same shape as
        //    the invoice tables with a GH_/GI_/GRX_/GE_ prefix instead of INVH_
        //    / INVI_ / INVX_ / (no expense equivalent).
        builder.Entity<OtGrHead>(entity =>
        {
            entity.ToTable("OT_GR_HEAD");
            entity.HasKey(e => e.GhSysId);
            entity.Property(e => e.GhSysId).HasColumnName("GH_SYS_ID").ValueGeneratedNever();
            entity.Property(e => e.GhCompCode).HasColumnName("GH_COMP_CODE").HasMaxLength(3).IsRequired();
            entity.Property(e => e.GhTxnCode).HasColumnName("GH_TXN_CODE").HasMaxLength(3).IsRequired();
            entity.Property(e => e.GhNo).HasColumnName("GH_NO");
            entity.Property(e => e.GhDt).HasColumnName("GH_DT");
            entity.Property(e => e.GhAcntYearMth).HasColumnName("GH_ACNT_YEAR_MTH");
            entity.Property(e => e.GhRefFrom).HasColumnName("GH_REF_FROM").HasMaxLength(5).IsRequired();
            entity.Property(e => e.GhRefTxnCode).HasColumnName("GH_REF_TXN_CODE").HasMaxLength(3);
            entity.Property(e => e.GhRefNo).HasColumnName("GH_REF_NO");
            entity.Property(e => e.GhRefSysId).HasColumnName("GH_REF_SYS_ID");
            entity.Property(e => e.GhLocnCode).HasColumnName("GH_LOCN_CODE").HasMaxLength(4).IsRequired();
            entity.Property(e => e.GhSuppCode).HasColumnName("GH_SUPP_CODE").HasMaxLength(6).IsRequired();
            entity.Property(e => e.GhSuppDelRef).HasColumnName("GH_SUPP_DEL_REF").HasMaxLength(30);
            entity.Property(e => e.GhSuppInvRef).HasColumnName("GH_SUPP_INV_REF").HasMaxLength(30);
            entity.Property(e => e.GhSuppInvDt).HasColumnName("GH_SUPP_INV_DT");
            entity.Property(e => e.GhCostingFlag).HasColumnName("GH_COSTING_FLAG").HasMaxLength(1);
            entity.Property(e => e.GhCurrCode).HasColumnName("GH_CURR_CODE").HasMaxLength(3);
            entity.Property(e => e.GhExgeRate).HasColumnName("GH_EXGE_RATE");
            entity.Property(e => e.GhDiscPerc).HasColumnName("GH_DISC_PERC");
            entity.Property(e => e.GhFcDiscVal).HasColumnName("GH_FC_DISC_VAL");
            entity.Property(e => e.GhRemark).HasColumnName("GH_REMARK").HasMaxLength(200);
            entity.Property(e => e.GhStatus).HasColumnName("GH_STATUS");
            entity.Property(e => e.GhAprStatus).HasColumnName("GH_APR_STATUS").HasMaxLength(1);
            entity.Property(e => e.GhPrintStatus).HasColumnName("GH_PRINT_STATUS");
            entity.Property(e => e.GhThTranCode).HasColumnName("GH_TH_TRAN_CODE").HasMaxLength(3);
            entity.Property(e => e.GhThDocNo).HasColumnName("GH_TH_DOC_NO");
            entity.Property(e => e.GhThDocDt).HasColumnName("GH_TH_DOC_DT");
            entity.Property(e => e.GhAnnotation).HasColumnName("GH_ANNOTATION").HasMaxLength(2000);
            entity.Property(e => e.GhMainAcntCode).HasColumnName("GH_MAIN_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.GhSubAcntCode).HasColumnName("GH_SUB_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.GhDivnCode).HasColumnName("GH_DIVN_CODE").HasMaxLength(6);
            entity.Property(e => e.GhDeptCode).HasColumnName("GH_DEPT_CODE").HasMaxLength(6);
            entity.Property(e => e.GhBoeFlag).HasColumnName("GH_BOE_FLAG").HasMaxLength(1);
            entity.Property(e => e.GhCrDt).HasColumnName("GH_CR_DT");
            entity.Property(e => e.GhCrUid).HasColumnName("GH_CR_UID").HasMaxLength(10);
            entity.Property(e => e.GhUpdDt).HasColumnName("GH_UPD_DT");
            entity.Property(e => e.GhUpdUid).HasColumnName("GH_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.GhBthStatus).HasColumnName("GH_BTH_STATUS").HasMaxLength(1);
            entity.Property(e => e.GhNtLocnCode).HasColumnName("GH_NT_LOCN_CODE").HasMaxLength(4);
            entity.Property(e => e.GhDocTotal).HasColumnName("GH_DOC_TOTAL");
            entity.Property(e => e.GhCustomsDeposit).HasColumnName("GH_CUSTOMS_DEPOSIT");
            entity.Property(e => e.GhEntryPrintStatus).HasColumnName("GH_ENTRY_PRINT_STATUS");
            entity.Property(e => e.GhCustomsDeclaration).HasColumnName("GH_CUSTOMS_DECLARATION");
        });

        builder.Entity<OtGrItem>(entity =>
        {
            entity.ToTable("OT_GR_ITEM");
            entity.HasKey(e => e.GiSysId);
            entity.Property(e => e.GiSysId).HasColumnName("GI_SYS_ID").ValueGeneratedNever();
            entity.Property(e => e.GiGhSysId).HasColumnName("GI_GH_SYS_ID");
            entity.Property(e => e.GiSiSysId).HasColumnName("GI_SI_SYS_ID");
            entity.Property(e => e.GiPiSysId).HasColumnName("GI_PI_SYS_ID");
            entity.Property(e => e.GiItemCode).HasColumnName("GI_ITEM_CODE").HasMaxLength(20);
            entity.Property(e => e.GiUomCode).HasColumnName("GI_UOM_CODE").HasMaxLength(3);
            entity.Property(e => e.GiShipQty).HasColumnName("GI_SHIP_QTY");
            entity.Property(e => e.GiShipQtyLs).HasColumnName("GI_SHIP_QTY_LS");
            entity.Property(e => e.GiShipQtyBu).HasColumnName("GI_SHIP_QTY_BU");
            entity.Property(e => e.GiQty).HasColumnName("GI_QTY");
            entity.Property(e => e.GiQtyLs).HasColumnName("GI_QTY_LS");
            entity.Property(e => e.GiQtyBu).HasColumnName("GI_QTY_BU");
            entity.Property(e => e.GiSriQtyBu).HasColumnName("GI_SRI_QTY_BU");
            entity.Property(e => e.GiRate).HasColumnName("GI_RATE");
            entity.Property(e => e.GiDiscPerc).HasColumnName("GI_DISC_PERC");
            entity.Property(e => e.GiFcDiscVal).HasColumnName("GI_FC_DISC_VAL");
            entity.Property(e => e.GiFcVal).HasColumnName("GI_FC_VAL");
            entity.Property(e => e.GiFcValAfterHDisc).HasColumnName("GI_FC_VAL_AFTER_H_DISC");
            entity.Property(e => e.GiLcValAfterHDisc).HasColumnName("GI_LC_VAL_AFTER_H_DISC");
            entity.Property(e => e.GiLandCost).HasColumnName("GI_LAND_COST");
            entity.Property(e => e.GiMainAcntCode).HasColumnName("GI_MAIN_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.GiSubAcntCode).HasColumnName("GI_SUB_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.GiDivnCode).HasColumnName("GI_DIVN_CODE").HasMaxLength(6);
            entity.Property(e => e.GiDeptCode).HasColumnName("GI_DEPT_CODE").HasMaxLength(6);
            entity.Property(e => e.GiFocFlagYn).HasColumnName("GI_FOC_FLAG_YN").HasMaxLength(1);
            entity.Property(e => e.GiExpAllocYn).HasColumnName("GI_EXP_ALLOC_YN").HasMaxLength(1);
            entity.Property(e => e.GiCrDt).HasColumnName("GI_CR_DT");
            entity.Property(e => e.GiCrUid).HasColumnName("GI_CR_UID").HasMaxLength(10);
            entity.Property(e => e.GiUpdDt).HasColumnName("GI_UPD_DT");
            entity.Property(e => e.GiUpdUid).HasColumnName("GI_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.GiWiSysId).HasColumnName("GI_WI_SYS_ID");
            entity.Property(e => e.GiWiQty).HasColumnName("GI_WI_QTY");
            entity.Property(e => e.GiWiQtyLs).HasColumnName("GI_WI_QTY_LS");
            entity.Property(e => e.GiWiQtyBu).HasColumnName("GI_WI_QTY_BU");
            entity.Property(e => e.GiSlQtyBu).HasColumnName("GI_SL_QTY_BU");
            entity.Property(e => e.GiItemDesc1).HasColumnName("GI_ITEM_DESC_1").HasMaxLength(100);
            entity.Property(e => e.GiItemDesc2).HasColumnName("GI_ITEM_DESC_2").HasMaxLength(100);
            entity.Property(e => e.GiItemDesc3).HasColumnName("GI_ITEM_DESC_3").HasMaxLength(200);
            entity.Property(e => e.GiBarCode).HasColumnName("GI_BAR_CODE").HasMaxLength(200);
            entity.Property(e => e.GiLocnCode).HasColumnName("GI_LOCN_CODE").HasMaxLength(10);
            entity.Property(e => e.GiDt).HasColumnName("GI_DT");
            entity.Property(e => e.GiCompCode).HasColumnName("GI_COMP_CODE").HasMaxLength(3);
        });

        builder.Entity<OtGrTax>(entity =>
        {
            entity.ToTable("OT_GR_TAX");
            entity.HasKey(e => e.GrxSysId);
            entity.Property(e => e.GrxSysId).HasColumnName("GRX_SYS_ID").ValueGeneratedNever();
            entity.Property(e => e.GrxType).HasColumnName("GRX_TYPE").HasMaxLength(1);
            entity.Property(e => e.GrxGhSysId).HasColumnName("GRX_GH_SYS_ID");
            entity.Property(e => e.GrxGiSysId).HasColumnName("GRX_GI_SYS_ID");
            entity.Property(e => e.GrxTaxCode).HasColumnName("GRX_TAX_CODE").HasMaxLength(5);
            entity.Property(e => e.GrxTaxPerc).HasColumnName("GRX_TAX_PERC");
            entity.Property(e => e.GrxTaxVal).HasColumnName("GRX_TAX_VAL");
            entity.Property(e => e.GrxTaxAfterDisc).HasColumnName("GRX_TAX_AFTER_DISC").HasMaxLength(1);
            entity.Property(e => e.GrxLcVal).HasColumnName("GRX_LC_VAL");
            entity.Property(e => e.GrxMainAcntCode).HasColumnName("GRX_MAIN_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.GrxSubAcntCode).HasColumnName("GRX_SUB_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.GrxDivnCode).HasColumnName("GRX_DIVN_CODE").HasMaxLength(6);
            entity.Property(e => e.GrxDeptCode).HasColumnName("GRX_DEPT_CODE").HasMaxLength(6);
            entity.Property(e => e.GrxTaxableAmt).HasColumnName("GRX_TAXABLE_AMT");
            entity.Property(e => e.GrxExchRate).HasColumnName("GRX_EXCH_RATE");
            entity.Property(e => e.GrxFcTaxVal).HasColumnName("GRX_FC_TAX_VAL");
            entity.Property(e => e.GrxLcTaxVal).HasColumnName("GRX_LC_TAX_VAL");
            entity.Property(e => e.GrxItUnitSelPrice).HasColumnName("GRX_IT_UNIT_SEL_PRICE");
            entity.Property(e => e.GrxCalcType).HasColumnName("GRX_CALC_TYPE").HasMaxLength(20);
            entity.Property(e => e.GrxGroup).HasColumnName("GRX_GROUP").HasMaxLength(20);
            entity.Property(e => e.GrxRevMainAcntCode).HasColumnName("GRX_REV_MAIN_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.GrxRevSubAcntCode).HasColumnName("GRX_REV_SUB_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.GrxRevYn).HasColumnName("GRX_REV_YN").HasMaxLength(1);
            entity.Property(e => e.GrxCrDt).HasColumnName("GRX_CR_DT");
            entity.Property(e => e.GrxCrUid).HasColumnName("GRX_CR_UID").HasMaxLength(10);
            entity.Property(e => e.GrxUpdDt).HasColumnName("GRX_UPD_DT");
            entity.Property(e => e.GrxUpdUid).HasColumnName("GRX_UPD_UID").HasMaxLength(10);
        });

        builder.Entity<OtGrExp>(entity =>
        {
            entity.ToTable("OT_GR_EXP");
            entity.HasKey(e => e.GeSysId);
            entity.Property(e => e.GeSysId).HasColumnName("GE_SYS_ID").ValueGeneratedNever();
            entity.Property(e => e.GeGhSysId).HasColumnName("GE_GH_SYS_ID");
            entity.Property(e => e.GeExpCode).HasColumnName("GE_EXP_CODE").HasMaxLength(5);
            entity.Property(e => e.GeAllocBy).HasColumnName("GE_ALLOC_BY").HasMaxLength(1);
            entity.Property(e => e.GeCurrCode).HasColumnName("GE_CURR_CODE").HasMaxLength(3);
            entity.Property(e => e.GeExgeRate).HasColumnName("GE_EXGE_RATE");
            entity.Property(e => e.GePerc).HasColumnName("GE_PERC");
            entity.Property(e => e.GeLcVal).HasColumnName("GE_LC_VAL");
            entity.Property(e => e.GeFcVal).HasColumnName("GE_FC_VAL");
            entity.Property(e => e.GeMainAcntCode).HasColumnName("GE_MAIN_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.GeSubAcntCode).HasColumnName("GE_SUB_ACNT_CODE").HasMaxLength(6);
            entity.Property(e => e.GeDeptCode).HasColumnName("GE_DEPT_CODE").HasMaxLength(6);
            entity.Property(e => e.GeDivnCode).HasColumnName("GE_DIVN_CODE").HasMaxLength(6);
            entity.Property(e => e.GeCrDt).HasColumnName("GE_CR_DT");
            entity.Property(e => e.GeCrUid).HasColumnName("GE_CR_UID").HasMaxLength(10);
            entity.Property(e => e.GeUpdDt).HasColumnName("GE_UPD_DT");
            entity.Property(e => e.GeUpdUid).HasColumnName("GE_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.GeTaxCode).HasColumnName("GE_TAX_CODE").HasMaxLength(5);
            entity.Property(e => e.GeInvNo).HasColumnName("GE_INV_NO").HasMaxLength(20);
            entity.Property(e => e.GeInvDt).HasColumnName("GE_INV_DT");
            entity.Property(e => e.GeTrnNo).HasColumnName("GE_TRN_NO").HasMaxLength(100);
            entity.Property(e => e.GeTrnEntity).HasColumnName("GE_TRN_ENTITY").HasMaxLength(150);
        });

        builder.Entity<FmDivision>(entity =>
        {
            entity.ToTable("FM_DIVISION");
            entity.HasKey(e => new { e.CompCode, e.DivnCode });
            entity.Property(e => e.CompCode).HasColumnName("DIVN_COMP_CODE");
            entity.Property(e => e.DivnCode).HasColumnName("DIVN_CODE");
            entity.Property(e => e.DivnName).HasColumnName("DIVN_NAME").HasMaxLength(30).IsRequired();
            entity.Property(e => e.DivnShortName).HasColumnName("DIVN_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.DivnHeader).HasColumnName("DIVN_HEADER").HasMaxLength(10);
            entity.Property(e => e.DivnIncharge).HasColumnName("DIVN_INCHARGE").HasMaxLength(15);
            entity.Property(e => e.FrzFlag).HasColumnName("DIVN_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.DivnCrUid).HasColumnName("DIVN_CR_UID").HasMaxLength(10);
            entity.Property(e => e.DivnCrDt).HasColumnName("DIVN_CR_DT");
            entity.Property(e => e.DivnUpdUid).HasColumnName("DIVN_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.DivnUpdDt).HasColumnName("DIVN_UPD_DT");
            // DIVN_SYS_ID (identity) and DIVN_REV_NO are intentionally unmapped.
        });

        builder.Entity<OmTxnDivision>(entity =>
        {
            entity.ToTable("OM_TXN_DIVISION");
            entity.HasKey(e => new { e.TxnCode, e.DivnCode, e.DivnCompCode });
            entity.Property(e => e.TxnCode).HasColumnName("TXND_TXN_CODE").HasMaxLength(3);
            entity.Property(e => e.DivnCode).HasColumnName("TXND_DIVN_CODE").HasMaxLength(6);
            entity.Property(e => e.DivnCompCode).HasColumnName("TXND_DIVN_COMP_CODE").HasMaxLength(3).IsRequired();
            entity.Property(e => e.FrzFlag).HasColumnName("TXND_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.TxndCrUid).HasColumnName("TXND_CR_UID").HasMaxLength(10);
            entity.Property(e => e.TxndCrDt).HasColumnName("TXND_CR_DT");
            entity.Property(e => e.TxndUpdUid).HasColumnName("TXND_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.TxndUpdDt).HasColumnName("TXND_UPD_DT");
        });

        builder.Entity<FmDepartment>(entity =>
        {
            entity.ToTable("FM_DEPARTMENT");
            // Key order must match MasterDef.KeyProps — that is the order EF's
            // FindAsync expects the parts in.
            entity.HasKey(e => new { e.CompCode, e.DivnCode, e.DeptCode });
            entity.Property(e => e.CompCode).HasColumnName("DEPT_COMP_CODE").HasMaxLength(3);
            entity.Property(e => e.DivnCode).HasColumnName("DEPT_DIVN_CODE").HasMaxLength(6);
            entity.Property(e => e.DeptCode).HasColumnName("DEPT_CODE").HasMaxLength(6);
            entity.Property(e => e.DeptName).HasColumnName("DEPT_NAME").HasMaxLength(30).IsRequired();
            entity.Property(e => e.DeptShortName).HasColumnName("DEPT_SHORT_NAME").HasMaxLength(15);
            entity.Property(e => e.DeptHeader).HasColumnName("DEPT_HEADER").HasMaxLength(10);
            entity.Property(e => e.DeptIncharge).HasColumnName("DEPT_INCHARGE").HasMaxLength(15);
            entity.Property(e => e.FrzFlag).HasColumnName("DEPT_FRZ_FLAG").HasMaxLength(1);
            entity.Property(e => e.DeptCrUid).HasColumnName("DEPT_CR_UID").HasMaxLength(10);
            entity.Property(e => e.DeptCrDt).HasColumnName("DEPT_CR_DT");
            entity.Property(e => e.DeptUpdUid).HasColumnName("DEPT_UPD_UID").HasMaxLength(10);
            entity.Property(e => e.DeptUpdDt).HasColumnName("DEPT_UPD_DT");
        });

        builder.Entity<OmLocation>(entity =>
        {
            entity.ToTable("OM_LOCATION");
            entity.HasKey(e => e.LocnCode);
            entity.Property(e => e.LocnCode).HasColumnName("LOCN_CODE");
            entity.Property(e => e.LocnName).HasColumnName("LOCN_NAME");
            entity.Property(e => e.CompCode).HasColumnName("LOCN_COMP_CODE");
            entity.Property(e => e.FrzFlag).HasColumnName("LOCN_FRZ_FLAG");
        });

        builder.Entity<AdmGroup>(entity =>
        {
            entity.ToTable("ADM_GROUP");
            entity.HasKey(e => e.GroupId);
            entity.Property(e => e.GroupId).HasColumnName("GROUP_ID");
            entity.Property(e => e.GroupName).HasColumnName("GROUP_DESC");
        });

        builder.Entity<AdmMenu>(entity =>
        {
            entity.ToTable("ADM_MENU");
            entity.HasKey(e => e.MenuId);
            entity.Property(e => e.MenuId).HasColumnName("MENU_ID");
            entity.Property(e => e.MenuScrName).HasColumnName("MENU_SCR_NAME");
            entity.Property(e => e.MenuParentId).HasColumnName("MENU_PARENT_ID");
            entity.Property(e => e.MenuAction).HasColumnName("MENU_ACTION");
            entity.Property(e => e.MenuActionType).HasColumnName("MENU_ACTION_TYPE");
            entity.Property(e => e.MenuDispSeqNo).HasColumnName("MENU_DISP_SEQ_NO");
            entity.Property(e => e.MenuBigYn).HasColumnName("MENU_BIG_YN");
            entity.Property(e => e.MenuOthersYn).HasColumnName("MENU_OTHERS_YN");
            entity.Property(e => e.MenuWebAcess).HasColumnName("MENU_WEB_ACCES");
            entity.Property(e => e.MenuHelpText1).HasColumnName("MENU_HELP_TEXT_1");
            entity.Property(e => e.MenuHelpText2).HasColumnName("MENU_HELP_TEXT_2");
            entity.Property(e => e.MenuRemarks).HasColumnName("MENU_REMARKS");
            entity.Property(e => e.MenuWebAction).HasColumnName("MENU_WEB_ACTION");
            entity.Property(e => e.MenuFrzFlag).HasColumnName("MENU_FRZ_FLAG");
            // Transaction linkage for Form menus. These columns do not exist yet —
            // run db/ADM_MENU_TXN_COLUMNS.sql, then swap Ignore() for the mapping
            // below to switch the feature on. Mapping them before the DDL runs makes
            // EF emit them in every ADM_MENU SELECT, breaking all menu reads (ORA-00904).
            entity.Ignore(e => e.MenuTxnModule);
            entity.Ignore(e => e.MenuTxnType);
            entity.Ignore(e => e.MenuTxnCode);
            // entity.Property(e => e.MenuTxnModule).HasColumnName("MENU_TXN_MODULE").HasMaxLength(1);
            // entity.Property(e => e.MenuTxnType).HasColumnName("MENU_TXN_TYPE").HasMaxLength(10);
            // entity.Property(e => e.MenuTxnCode).HasColumnName("MENU_TXN_CODE").HasMaxLength(3);
            entity.Property(e => e.MenuCrUid).HasColumnName("MENU_CR_UID");
            entity.Property(e => e.MenuCrDt).HasColumnName("MENU_CR_DT");
            entity.Property(e => e.MenuUpdUid).HasColumnName("MENU_UPD_UID");
            entity.Property(e => e.MenuUpdDt).HasColumnName("MENU_UPD_DT");
            // LEVEL is an Oracle CONNECT BY pseudocolumn, not a real column — computed in memory.
            entity.Ignore(e => e.MenuLevel);
            // MENU_IMAGE holds a Lucide icon name for the web sidebar (see
            // db/ADM_MENU_IMAGE.sql, which adds the column and seeds it).
            entity.Property(e => e.MenuImage).HasColumnName("MENU_IMAGE").HasMaxLength(40);
            // MENU_ICO is a BLOB (legacy desktop icon); never needed for the menu list.
        });

        builder.Entity<AdmClientMenu>(entity =>
        {
            entity.ToTable("ADM_CLIENT_MENU");
            entity.HasKey(e => new { e.ClientId, e.MenuId });
        });

        builder.Entity<AdmCompanyMenu>(entity =>
        {
            entity.ToTable("ADM_COMPANY_MENU");
            entity.HasKey(e => new { e.CompCode, e.MenuId });
        });

        builder.Entity<AdmGroupMenu>(entity =>
        {
            entity.ToTable("ADM_GROUP_MENU");
            entity.HasKey(e => new { e.GroupId, e.MenuId });
            entity.Property(e => e.GroupId).HasColumnName("GM_GROUP_ID");
            entity.Property(e => e.MenuId).HasColumnName("GM_MENU_ID");
            entity.Property(e => e.AllowInsert).HasColumnName("GM_ALLOW_INST").HasMaxLength(1);
            entity.Property(e => e.AllowUpdate).HasColumnName("GM_ALLOW_UPDT").HasMaxLength(1);
            entity.Property(e => e.AllowDelete).HasColumnName("GM_ALLOW_DELT").HasMaxLength(1);
            entity.Property(e => e.AllowView).HasColumnName("GM_ALLOW_VIEW").HasMaxLength(1);
            entity.Property(e => e.AllowPrint).HasColumnName("GM_ALLOW_PRNT").HasMaxLength(1);
            entity.Property(e => e.AllowMail).HasColumnName("GM_ALLOW_MAIL").HasMaxLength(1);
            entity.Property(e => e.AllowExport).HasColumnName("GM_ALLOW_EXPT").HasMaxLength(1);
            entity.Property(e => e.CrUid).HasColumnName("GM_CR_UID");
            entity.Property(e => e.CrDt).HasColumnName("GM_CR_DT");
            entity.Property(e => e.UpdUid).HasColumnName("GM_UPD_UID");
            entity.Property(e => e.UpdDt).HasColumnName("GM_UPD_DT");
        });

        builder.Entity<AdmGroupMenuComp>(entity =>
        {
            entity.ToTable("ADM_GROUP_MENU_COMP");
            entity.HasKey(e => new { e.GroupId, e.MenuId, e.CompCode });
            entity.Property(e => e.GroupId).HasColumnName("GMC_GROUP_ID");
            entity.Property(e => e.MenuId).HasColumnName("GMC_MENU_ID");
            entity.Property(e => e.CompCode).HasColumnName("GMC_COMP_CODE");
            entity.Property(e => e.CrUid).HasColumnName("GMC_CR_UID");
            entity.Property(e => e.CrDt).HasColumnName("GMC_CR_DT");
            entity.Property(e => e.UpdUid).HasColumnName("GMC_UPD_UID");
            entity.Property(e => e.UpdDt).HasColumnName("GMC_UPD_DT");
        });

        builder.Entity<AdmUserComp>(entity =>
        {
            entity.ToTable("ADM_USER_COMP");
            entity.HasKey(e => new { e.UserId, e.CompCode });
            entity.Property(e => e.UserId).HasColumnName("UC_USER_ID");
            entity.Property(e => e.CompCode).HasColumnName("UC_COMP_CODE");
            entity.Property(e => e.CrUid).HasColumnName("UC_CR_UID");
            entity.Property(e => e.CrDt).HasColumnName("UC_CR_DT");
        });

        builder.Entity<AdmUserCompDivision>(entity =>
        {
            entity.ToTable("ADM_USER_COMP_DIVISION");
            entity.HasKey(e => new { e.UserId, e.CompCode, e.DivnCode });
            entity.Property(e => e.UserId).HasColumnName("UCDN_USER_ID");
            entity.Property(e => e.CompCode).HasColumnName("UCDN_COMP_CODE");
            entity.Property(e => e.DivnCode).HasColumnName("UCDN_DIVN_CODE");
            entity.Property(e => e.FrzFlag).HasColumnName("UCDN_FRZ_FLAG");
            entity.Property(e => e.CrDt).HasColumnName("UCDN_CR_DT");
            entity.Property(e => e.CrUid).HasColumnName("UCDN_CR_UID");
            entity.Property(e => e.UpdUid).HasColumnName("UCDN_UPD_UID");
            entity.Property(e => e.UpdDt).HasColumnName("UCDN_UPD_DT");
        });

        builder.Entity<AdmUserLocation>(entity =>
        {
            entity.ToTable("ADM_USER_LOCATION");
            entity.HasKey(e => new { e.LocnCode, e.UserId });
            entity.Property(e => e.LocnCode).HasColumnName("UL_LOCN_CODE");
            entity.Property(e => e.UserId).HasColumnName("UL_USER_ID");
            entity.Property(e => e.FrzFlag).HasColumnName("UL_FRZ_FLAG");
            entity.Property(e => e.CrDt).HasColumnName("UL_CR_DT");
            entity.Property(e => e.CrUid).HasColumnName("UL_CR_UID");
            entity.Property(e => e.UpdUid).HasColumnName("UL_UPD_UID");
            entity.Property(e => e.UpdDt).HasColumnName("UL_UPD_DT");
            entity.Property(e => e.SysId).HasColumnName("UL_SYS_ID");
        });

        builder.Entity<AdmUserMenu>(entity =>
        {
            entity.ToTable("ADM_USER_MENU");
            entity.HasKey(e => new { e.UserId, e.MenuId });
            entity.Property(e => e.UserId).HasColumnName("UM_USER_ID");
            entity.Property(e => e.MenuId).HasColumnName("UM_MENU_ID");
            entity.Property(e => e.SeqNo).HasColumnName("UM_SEQ_NO");
            entity.Property(e => e.UgGrId).HasColumnName("UM_UG_GR_ID");
            entity.Property(e => e.MenuDesc).HasColumnName("UM_MENU_DESC");
            entity.Property(e => e.DeleteYn).HasColumnName("UM_DELETE_YN");
            entity.Property(e => e.FrzFlag).HasColumnName("UM_FRZ_FLAG");
        });

        // Passwordless sign-in credentials (WebAuthn / Windows Hello).
        builder.Entity<AdmUserCredential>(entity =>
        {
            entity.ToTable("ADM_USER_CREDENTIAL");
            entity.HasKey(e => e.CredentialId);
            entity.Property(e => e.CredentialId).HasColumnName("UC_CRED_ID");
            entity.Property(e => e.UserId).HasColumnName("UC_USER_ID");
            entity.Property(e => e.CompCode).HasColumnName("UC_COMP_CODE");
            entity.Property(e => e.PublicKey).HasColumnName("UC_PUBLIC_KEY");
            entity.Property(e => e.SignCount).HasColumnName("UC_SIGN_COUNT");
            entity.Property(e => e.Aaguid).HasColumnName("UC_AAGUID");
            entity.Property(e => e.DeviceName).HasColumnName("UC_DEVICE_NAME");
            entity.Property(e => e.CredType).HasColumnName("UC_CRED_TYPE");
            entity.Property(e => e.DeleteYn).HasColumnName("UC_DELETE_YN").HasMaxLength(1);
            entity.Property(e => e.CrUid).HasColumnName("UC_CR_UID");
            entity.Property(e => e.CrDt).HasColumnName("UC_CR_DT");
            entity.Property(e => e.LastUsedDt).HasColumnName("UC_LAST_USED_DT");
        });

        // Web-ERP favourites — its own table, so the legacy ADM_USER_MENU is untouched.
        builder.Entity<AdmUserFavMenu>(entity =>
        {
            entity.ToTable("ADM_USER_FAV_MENU");
            entity.HasKey(e => new { e.UserId, e.MenuId });
            entity.Property(e => e.UserId).HasColumnName("UF_USER_ID");
            entity.Property(e => e.MenuId).HasColumnName("UF_MENU_ID");
            entity.Property(e => e.SeqNo).HasColumnName("UF_SEQ_NO");
            entity.Property(e => e.DeleteYn).HasColumnName("UF_DELETE_YN").HasMaxLength(1);
            entity.Property(e => e.CrUid).HasColumnName("UF_CR_UID");
            entity.Property(e => e.CrDt).HasColumnName("UF_CR_DT");
            entity.Property(e => e.UpdUid).HasColumnName("UF_UPD_UID");
            entity.Property(e => e.UpdDt).HasColumnName("UF_UPD_DT");
        });
    }

    public override async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        var userId = _currentUserService.UserId ?? "System";
        var timestamp = DateTime.UtcNow;

        // Audit & soft-delete tracking for Auditable Entities
        foreach (var entry in ChangeTracker.Entries<AuditableEntity<Guid>>())
        {
            switch (entry.State)
            {
                case EntityState.Added:
                    entry.Entity.CreatedBy = userId;
                    entry.Entity.CreatedDate = timestamp;
                    entry.Entity.RowVersion = Guid.NewGuid();
                    break;

                case EntityState.Modified:
                    entry.Entity.UpdatedBy = userId;
                    entry.Entity.UpdatedDate = timestamp;
                    entry.Entity.RowVersion = Guid.NewGuid();
                    break;

                case EntityState.Deleted:
                    // Intercept hard delete and convert to soft delete
                    entry.State = EntityState.Modified;
                    entry.Entity.IsDeleted = true;
                    entry.Entity.DeletedBy = userId;
                    entry.Entity.DeletedDate = timestamp;
                    entry.Entity.RowVersion = Guid.NewGuid();
                    break;
            }
        }

        // Audit & soft-delete tracking for Identity Users
        foreach (var entry in ChangeTracker.Entries<ApplicationUser>())
        {
            switch (entry.State)
            {
                case EntityState.Added:
                    entry.Entity.CreatedBy = userId;
                    entry.Entity.CreatedDate = timestamp;
                    break;

                case EntityState.Modified:
                    entry.Entity.UpdatedBy = userId;
                    entry.Entity.UpdatedDate = timestamp;
                    break;

                case EntityState.Deleted:
                    entry.State = EntityState.Modified;
                    entry.Entity.IsDeleted = true;
                    entry.Entity.DeletedBy = userId;
                    entry.Entity.DeletedDate = timestamp;
                    break;
            }
        }

        // Snapshot row changes BEFORE saving (deleted rows detach afterwards), so the
        // workflow bridge can run trigger-equivalent logic on a trigger-less database.
        // Skipped entirely when Triggers:Mode != Workflow (e.g. Oracle has real triggers).
        var entityChanges = CaptureEntityChanges();

        var result = await base.SaveChangesAsync(cancellationToken);

        // Dispatch domain events registered in aggregate roots
        await DispatchDomainEventsAsync();

        // App-side "triggers": publish one notification per changed row.
        foreach (var change in entityChanges)
            await _publisher.Publish(change, cancellationToken);

        return result;
    }

    /// <summary>
    /// Snapshot Added/Modified/Deleted rows as <see cref="EntityChangedNotification"/>.
    /// Runs only when Triggers:Mode = Workflow; otherwise returns nothing so the
    /// Oracle path (native triggers) carries no overhead. Identity/auth rows are
    /// excluded — they are not business tables a trigger would fire on.
    /// </summary>
    private IReadOnlyList<EntityChangedNotification> CaptureEntityChanges()
    {
        if (!string.Equals(_configuration["Triggers:Mode"], "Workflow", StringComparison.OrdinalIgnoreCase))
            return System.Array.Empty<EntityChangedNotification>();

        var changes = new List<EntityChangedNotification>();
        foreach (var entry in ChangeTracker.Entries())
        {
            if (entry.Entity is ApplicationUser) continue;   // identity, not a business table
            if (entry.State is not (EntityState.Added or EntityState.Modified or EntityState.Deleted)) continue;

            var op = entry.State switch
            {
                EntityState.Added => EntityChangeOperation.Added,
                EntityState.Deleted => EntityChangeOperation.Deleted,
                _ => EntityChangeOperation.Modified,
            };

            // Key by DATABASE COLUMN name (e.g. CUST_CODE), so a trigger-replacement
            // workflow can build SQL directly from these snapshots.
            static string Col(Microsoft.EntityFrameworkCore.Metadata.IProperty p) => p.GetColumnName() ?? p.Name;

            var keys = entry.Properties.Where(p => p.Metadata.IsPrimaryKey())
                .ToDictionary(p => Col(p.Metadata), p => (object?)p.CurrentValue);
            var oldValues = entry.State == EntityState.Added
                ? new Dictionary<string, object?>()
                : entry.Properties.ToDictionary(p => Col(p.Metadata), p => (object?)p.OriginalValue);
            var newValues = entry.State == EntityState.Deleted
                ? new Dictionary<string, object?>()
                : entry.Properties.ToDictionary(p => Col(p.Metadata), p => (object?)p.CurrentValue);

            changes.Add(new EntityChangedNotification(
                entry.Metadata.GetTableName() ?? entry.Metadata.ClrType.Name,
                entry.Metadata.ClrType.Name, op, keys, oldValues, newValues));
        }
        return changes;
    }

    private async Task DispatchDomainEventsAsync()
    {
        var entitiesWithEvents = ChangeTracker.Entries<AggregateRoot<Guid>>()
            .Select(e => e.Entity)
            .Where(e => e.DomainEvents.Any())
            .ToArray();

        foreach (var entity in entitiesWithEvents)
        {
            var events = entity.DomainEvents.ToArray();
            entity.ClearDomainEvents();

            foreach (var domainEvent in events)
            {
                await _publisher.Publish(domainEvent);
            }
        }
    }
}
