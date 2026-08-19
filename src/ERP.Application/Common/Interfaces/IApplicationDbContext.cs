using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using ERP.Domain.Entities;

namespace ERP.Application.Common.Interfaces;

/// <summary>
/// Exposes database sets for application business logic, isolating the Application layer from Persistence implementation details.
/// </summary>
public interface IApplicationDbContext
{
    DbSet<Company> Companies { get; }
    DbSet<Branch> Branches { get; }
    DbSet<AdmUser> AdmUsers { get; }
    DbSet<AdmClient> AdmClients { get; }
    DbSet<FmCompany> FmCompanies { get; }
    DbSet<FmDivision> FmDivisions { get; }
    DbSet<OmLocation> OmLocations { get; }
    DbSet<AdmGroup> AdmGroups { get; }
    DbSet<AdmMenu> AdmMenus { get; }
    DbSet<AdmClientMenu> AdmClientMenus { get; }
    DbSet<AdmCompanyMenu> AdmCompanyMenus { get; }
    DbSet<AdmGroupMenu> AdmGroupMenus { get; }
    DbSet<AdmGroupMenuComp> AdmGroupMenuComps { get; }
    DbSet<AdmUserMenu> AdmUserMenus { get; }
    DbSet<AdmUserFavMenu> AdmUserFavMenus { get; }
    DbSet<AdmUserCredential> AdmUserCredentials { get; }
    DbSet<AdmUserComp> AdmUserComps { get; }
    DbSet<AdmUserCompDivision> AdmUserCompDivisions { get; }
    DbSet<AdmUserLocation> AdmUserLocations { get; }
    DbSet<FmCompAcntYear> FmCompAcntYears { get; }
    DbSet<OmTxnType> OmTxnTypes { get; }
    DbSet<FmTransType> FmTransTypes { get; }
    DbSet<OmTxn> OmTxns { get; }
    DbSet<FmTransaction> FmTransactions { get; }
    DbSet<OmCompParameter> OmCompParameters { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken);
}
