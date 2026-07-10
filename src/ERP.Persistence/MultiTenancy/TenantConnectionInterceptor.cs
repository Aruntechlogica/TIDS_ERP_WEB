using System.Data.Common;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore.Diagnostics;
using ERP.Application.Common.Interfaces;

namespace ERP.Persistence.MultiTenancy;

/// <summary>
/// Applies the tenant session context to each database connection when multi-tenancy is enabled.
///
///   • Oracle   → CALL ERPTIDS.PKG_TENANT.set_client(:client, :comp)  (drives VPD policies)
///   • Postgres → SET app.client_id / app.comp_code                    (drives RLS policies)
///
/// When <see cref="MultiTenancyOptions.Enabled"/> is false this is a no-op, so the same code
/// runs against a plain non-tenant database. This is the single on/off switch for VPD.
/// </summary>
public sealed class TenantConnectionInterceptor : DbConnectionInterceptor
{
    private readonly ICurrentUserService _currentUser;
    private readonly MultiTenancyOptions _options;

    public TenantConnectionInterceptor(ICurrentUserService currentUser, MultiTenancyOptions options)
    {
        _currentUser = currentUser;
        _options = options;
    }

    public override void ConnectionOpened(DbConnection connection, ConnectionEndEventData eventData)
        => ApplyTenant(connection);

    public override async Task ConnectionOpenedAsync(
        DbConnection connection, ConnectionEndEventData eventData, CancellationToken cancellationToken = default)
        => await ApplyTenantAsync(connection, cancellationToken);

    private bool ShouldApply(out string clientId, out string compCode)
    {
        clientId = _currentUser.ClientId ?? string.Empty;
        compCode = _currentUser.CompCode ?? string.Empty;
        // Skip when tenancy is off (normal DB) or there is no tenant on the request (e.g. login).
        return _options.Enabled && clientId.Length > 0;
    }

    private void ApplyTenant(DbConnection connection)
    {
        if (!ShouldApply(out var clientId, out var compCode)) return;
        using var cmd = connection.CreateCommand();
        Build(cmd, clientId, compCode);
        cmd.ExecuteNonQuery();
    }

    private async Task ApplyTenantAsync(DbConnection connection, CancellationToken ct)
    {
        if (!ShouldApply(out var clientId, out var compCode)) return;
        await using var cmd = connection.CreateCommand();
        Build(cmd, clientId, compCode);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    private void Build(DbCommand cmd, string clientId, string compCode)
    {
        var provider = _options.Provider?.Trim().ToLowerInvariant();
        if (provider == "postgres" || provider == "postgresql" || provider == "npgsql")
        {
            // Postgres: session variables read by RLS policies via current_setting('app.client_id').
            cmd.CommandText =
                "SELECT set_config('app.client_id', :p_client, false), " +
                "       set_config('app.comp_code', :p_comp, false)";
            AddParam(cmd, "p_client", clientId);
            AddParam(cmd, "p_comp", compCode);
        }
        else
        {
            // Oracle: package call that sets the ERP_CTX context read by VPD predicates.
            cmd.CommandText = "BEGIN ERPTIDS.PKG_TENANT.set_client(:p_client, :p_comp); END;";
            AddParam(cmd, "p_client", clientId);
            AddParam(cmd, "p_comp", compCode);
        }
    }

    private static void AddParam(DbCommand cmd, string name, string value)
    {
        var p = cmd.CreateParameter();
        p.ParameterName = name;
        p.Value = value;
        cmd.Parameters.Add(p);
    }
}
