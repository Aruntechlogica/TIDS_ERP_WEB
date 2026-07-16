using ERP.Workflows.Approvals;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace ERP.Workflows;

/// <summary>Marker type for discovering workflows defined in this assembly.</summary>
public sealed class WorkflowsAssemblyMarker { }

/// <summary>
/// Workflow features for the ERP.
///
/// NOTE: The Elsa engine packages are referenced but NOT yet activated — Elsa
/// 3.5.3 is binary-incompatible with this solution's EF Core 10 (throws
/// MissingMethodException at runtime) and its auth registers a conflicting
/// "Bearer" scheme. Re-enable Elsa once a version targeting EF Core 10 ships.
///
/// The Approval Center below is self-contained (its own SQLite store, no Elsa
/// dependency) and works on EF Core 10 today.
/// </summary>
public static class WorkflowsModule
{
    public static IServiceCollection AddErpWorkflows(this IServiceCollection services, IConfiguration configuration)
    {
        // ── Approval Center — its own SQLite store, separate from Oracle ──
        var approvalsConn = configuration.GetConnectionString("ApprovalsDb")
                            ?? "Data Source=approvals.db;Cache=Shared";
        services.AddDbContext<ApprovalsDbContext>(o => o.UseSqlite(approvalsConn));
        services.AddScoped<IApprovalService, ApprovalService>();

        return services;
    }

    /// <summary>Ensures the Approval Center store exists. Call once at startup.</summary>
    public static async Task InitApprovalsStoreAsync(this IServiceProvider services)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApprovalsDbContext>();
        await db.Database.EnsureCreatedAsync();
    }
}
