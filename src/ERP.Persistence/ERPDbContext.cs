using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using MediatR;
using ERP.SharedKernel;
using ERP.Domain.Entities;
using ERP.Identity;
using ERP.Application.Common.Interfaces;

namespace ERP.Persistence;

/// <summary>
/// Database context for the ERP platform. 
/// Integrates ASP.NET Identity with standard business entities under the ERPTIDS schema.
/// </summary>
public class ERPDbContext : IdentityDbContext<ApplicationUser, IdentityRole<Guid>, Guid>, IApplicationDbContext
{
    private readonly ICurrentUserService _currentUserService;
    private readonly IPublisher _publisher;

    public DbSet<Company> Companies => Set<Company>();
    public DbSet<Branch> Branches => Set<Branch>();
    public DbSet<AdmUser> AdmUsers => Set<AdmUser>();
    public DbSet<AdmClient> AdmClients => Set<AdmClient>();
    public DbSet<FmCompany> FmCompanies => Set<FmCompany>();
    public DbSet<FmCurrency> FmCurrencies => Set<FmCurrency>();
    public DbSet<OmCountry> OmCountries => Set<OmCountry>();
    public DbSet<OmExpense> OmExpenses => Set<OmExpense>();
    public DbSet<FmMainAccount> FmMainAccounts => Set<FmMainAccount>();
    public DbSet<FmSubAccount> FmSubAccounts => Set<FmSubAccount>();
    public DbSet<FmMainSub> FmMainSubs => Set<FmMainSub>();
    public DbSet<OmReason> OmReasons => Set<OmReason>();
    public DbSet<OmTerm> OmTerms => Set<OmTerm>();
    public DbSet<OmSalesman> OmSalesmen => Set<OmSalesman>();
    public DbSet<OmSalesmanComp> OmSalesmanComps => Set<OmSalesmanComp>();
    public DbSet<OmSalesmanCompDivn> OmSalesmanCompDivns => Set<OmSalesmanCompDivn>();
    public DbSet<FmDivision> FmDivisions => Set<FmDivision>();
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
        IPublisher publisher) : base(options)
    {
        _currentUserService = currentUserService;
        _publisher = publisher;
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

        var result = await base.SaveChangesAsync(cancellationToken);

        // Dispatch domain events registered in aggregate roots
        await DispatchDomainEventsAsync();

        return result;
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
