using Elsa.Extensions;
using ERP.Application.Common.Events;
using ERP.Workflows.Bridge;
using ERP.Workflows.Workflows;
using MediatR;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using static Elsa.Persistence.EFCore.Extensions.SqliteProvidersExtensions;
using static Elsa.Persistence.EFCore.Extensions.SqlServerProvidersExtensions;
using static Elsa.Persistence.EFCore.Extensions.PostgreSqlProvidersExtensions;
using ManagementExt = Elsa.Persistence.EFCore.Modules.Management.WorkflowManagementFeatureExtensions;
using RuntimeExt = Elsa.Persistence.EFCore.Modules.Runtime.Extensions;

namespace ERP.Workflows;

/// <summary>Marker type for discovering workflows defined in this assembly.</summary>
public sealed class WorkflowsAssemblyMarker { }

/// <summary>
/// Elsa workflow engine for the ERP.
///
/// Purpose: run business logic that legacy Oracle triggers used to run, in the
/// APPLICATION layer, so the ERP behaves the same on a database that has no
/// triggers (e.g. Cassandra). Workflow definitions are versioned and can differ
/// per client, which is why a workflow engine (not just a SaveChanges hook) is used.
///
/// Persistence is configurable so each client can point Elsa at its own store:
///   Workflows:Provider          = Sqlite | SqlServer | PostgreSql   (default Sqlite)
///   Workflows:ConnectionString  = provider connection string        (default elsa.db)
///
/// A separate flag decides whether these workflows actually fire:
///   Triggers:Mode = Database | Workflow
///     Database  → the target DB already has native triggers; app does nothing.
///     Workflow  → the target DB has no triggers; Elsa runs the logic instead.
/// Phase 1 registers the engine and one sample workflow; the entity-change bridge
/// that dispatches per-trigger workflows lands in a later phase.
/// </summary>
public static class WorkflowsModule
{
    public static IServiceCollection AddErpWorkflows(this IServiceCollection services, IConfiguration configuration)
    {
        // Master off-switch. Default OFF so the engine is NOT even registered unless
        // explicitly enabled — a deploy with this false behaves exactly as before:
        // no Elsa, no elsa.db, no startup change. Turn on only on a writable host
        // when you actually want workflows to run.
        if (!configuration.GetValue("Workflows:Enabled", false))
            return services;

        var provider = (configuration["Workflows:Provider"] ?? "Sqlite").Trim().ToLowerInvariant();
        var conn = configuration["Workflows:ConnectionString"] ?? "Data Source=elsa.db;Cache=Shared";

        services.AddElsa(elsa =>
        {
            // Definitions (the versioned, per-client workflow bodies) and instances.
            elsa.UseWorkflowManagement(m => ManagementExt.UseEntityFrameworkCore(m, ef =>
            {
                switch (provider)
                {
                    case "sqlserver":  ef.UseSqlServer(conn); break;
                    case "postgresql": ef.UsePostgreSql(conn); break;
                    default:           ef.UseSqlite(conn); break;
                }
            }));

            // Runtime state (running/suspended instances, bookmarks).
            elsa.UseWorkflowRuntime(r => RuntimeExt.UseEntityFrameworkCore(r, ef =>
            {
                switch (provider)
                {
                    case "sqlserver":  ef.UseSqlServer(conn); break;
                    case "postgresql": ef.UsePostgreSql(conn); break;
                    default:           ef.UseSqlite(conn); break;
                }
            }));

            // Code-defined workflows shipped with the app. Client-specific JSON
            // definitions are layered on top through the management store.
            elsa.AddWorkflow<HelloTriggerWorkflow>();
            elsa.AddWorkflow<CustomerTriggerWorkflow>();
            elsa.AddWorkflow<StockConfirmOnPrintWorkflow>();
            elsa.AddWorkflow<ItemTaxSeedWorkflow>();
            elsa.AddWorkflow<ItemVatUpdateWorkflow>();
            elsa.AddWorkflow<ItemBarcodeSeedWorkflow>();
        });

        // Entity-change → workflow bridge (the app-side "trigger"). The handler
        // lives in this assembly, so register it with MediatR explicitly — the
        // Application-assembly scan does not see it.
        services.AddScoped<IEntityChangeContext, EntityChangeContext>();
        services.AddTransient<INotificationHandler<EntityChangedNotification>, EntityChangeWorkflowBridge>();

        return services;
    }
}
