namespace ERP.Persistence.MultiTenancy;

/// <summary>
/// Toggles tenant isolation on the data layer.
/// When <see cref="Enabled"/> is true the app sets the DB tenant session context on every
/// connection (so Oracle VPD / Postgres RLS filter rows by CLIENT_ID). When false the app
/// runs as a plain, non-tenant database and no context is set.
/// </summary>
public class MultiTenancyOptions
{
    public const string SectionName = "MultiTenancy";

    /// <summary>VPD/RLS mode when true; normal database when false.</summary>
    public bool Enabled { get; set; } = false;

    /// <summary>"Oracle" (default) or "Postgres" — selects how the tenant context is set.</summary>
    public string Provider { get; set; } = "Oracle";
}

public enum TenantProvider
{
    Oracle,
    Postgres,
}
