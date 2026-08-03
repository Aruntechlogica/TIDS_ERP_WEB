using Elsa.Extensions;
using static Elsa.Persistence.EFCore.Extensions.SqliteProvidersExtensions;
using static Elsa.Persistence.EFCore.Extensions.SqlServerProvidersExtensions;
using static Elsa.Persistence.EFCore.Extensions.PostgreSqlProvidersExtensions;
using ManagementExt = Elsa.Persistence.EFCore.Modules.Management.WorkflowManagementFeatureExtensions;
using RuntimeExt = Elsa.Persistence.EFCore.Modules.Runtime.Extensions;

// ─────────────────────────────────────────────────────────────────────────────
// Elsa Server host — the authoring/designer backend.
//
// Runs SEPARATELY from ERP.API so its authentication is fully isolated from the
// ERP's JWT. It exposes the Elsa Workflows REST API (default base /elsa/api) that
// the Elsa Studio browser designer talks to, and persists workflow DEFINITIONS to
// the SAME store the ERP runtime reads — so a workflow edited here is executed
// there. Nothing about the ERP's own login is touched.
// ─────────────────────────────────────────────────────────────────────────────

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;

var provider = (config["Workflows:Provider"] ?? "Sqlite").Trim().ToLowerInvariant();
var conn = config["Workflows:ConnectionString"] ?? "Data Source=elsa.db;Cache=Shared";
// A signing key for the Studio admin session. Override in appsettings / env for prod.
var signingKey = config["Elsa:SigningKey"]
                 ?? "CHANGE-ME-dev-signing-key-please-set-Elsa__SigningKey-32b+";
var studioOrigin = config["Elsa:StudioOrigin"] ?? "http://localhost:14000";

builder.Services.AddElsa(elsa =>
{
    // Elsa's OWN identity — separate admin login for the designer.
    elsa.UseIdentity(identity =>
    {
        identity.TokenOptions = options => options.SigningKey = signingKey;
        identity.UseAdminUserProvider();          // credentials from Elsa:Admin (default admin/password)
    });
    elsa.UseDefaultAuthentication();

    elsa.UseWorkflowManagement(m => ManagementExt.UseEntityFrameworkCore(m, ef =>
    {
        switch (provider)
        {
            case "sqlserver":  ef.UseSqlServer(conn); break;
            case "postgresql": ef.UsePostgreSql(conn); break;
            default:           ef.UseSqlite(conn); break;
        }
    }));
    elsa.UseWorkflowRuntime(r => RuntimeExt.UseEntityFrameworkCore(r, ef =>
    {
        switch (provider)
        {
            case "sqlserver":  ef.UseSqlServer(conn); break;
            case "postgresql": ef.UsePostgreSql(conn); break;
            default:           ef.UseSqlite(conn); break;
        }
    }));

    // JavaScript expressions on activities (optional but handy in the designer).
    elsa.UseJavaScript();

    // The REST API the Studio UI calls.
    elsa.UseWorkflowsApi();
});

// Override the built-in admin/password with Elsa:Admin from config. Runs as
// PostConfigure so it applies AFTER UseAdminUserProvider (which sets the defaults
// during AddElsa) — otherwise the defaults would win. No UI to change these.
var adminSection = builder.Configuration.GetSection("Elsa:Admin");
if (adminSection.Exists())
    builder.Services.PostConfigure<Elsa.Identity.Options.DefaultAdminUserOptions>(adminSection.Bind);

// Allow the Studio UI origin to call the API.
builder.Services.AddCors(cors => cors.AddDefaultPolicy(p => p
    .WithOrigins(studioOrigin)
    .AllowAnyHeader()
    .AllowAnyMethod()
    .WithExposedHeaders("*")));

var app = builder.Build();

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.UseWorkflowsApi();

app.Run();
