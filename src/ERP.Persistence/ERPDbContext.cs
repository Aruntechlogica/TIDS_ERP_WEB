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
    public DbSet<FmDivision> FmDivisions => Set<FmDivision>();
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
            entity.Property(e => e.CompCode).HasColumnName("COMP_CODE");
            entity.Property(e => e.CompName).HasColumnName("COMP_NAME");
            entity.Property(e => e.ClientId).HasColumnName("CLIENT_ID");
            entity.Property(e => e.CompShortName).HasColumnName("COMP_SHORT_NAME");
            entity.Property(e => e.CompNameInAr).HasColumnName("COMP_NAME_IN_AR");
            entity.Property(e => e.CompAdd1).HasColumnName("COMP_ADD_1");
            entity.Property(e => e.CompVatNo).HasColumnName("COMP_VAT_NO");
            entity.Property(e => e.CompBackgndColor).HasColumnName("COMP_BACKGND_COLOR");
            entity.Property(e => e.CompFrzFlag).HasColumnName("COMP_FRZ_FLAG");
        });

        builder.Entity<FmDivision>(entity =>
        {
            entity.ToTable("FM_DIVISION");
            entity.HasKey(e => new { e.CompCode, e.DivnCode });
            entity.Property(e => e.CompCode).HasColumnName("DIVN_COMP_CODE");
            entity.Property(e => e.DivnCode).HasColumnName("DIVN_CODE");
            entity.Property(e => e.DivnName).HasColumnName("DIVN_NAME");
            entity.Property(e => e.FrzFlag).HasColumnName("DIVN_FRZ_FLAG");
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
            // MENU_ICO is a BLOB; not needed for the menu list.
            entity.Ignore(e => e.MenuImage);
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
