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

// Custom admin credentials (optional). UseAdminUserProvider ignores config and is
// hardcoded to admin/password, so to change them we register a config-based user +
// role provider with a HASHED password instead.
var adminUser = config["Elsa:Admin:AdminUserName"];
var adminPass = config["Elsa:Admin:AdminPassword"];
var useCustomAdmin = !string.IsNullOrWhiteSpace(adminUser) && !string.IsNullOrWhiteSpace(adminPass)
    && !(string.Equals(adminUser, "admin", StringComparison.OrdinalIgnoreCase) && adminPass == "password");

builder.Services.AddElsa(elsa =>
{
    // Elsa's OWN identity — separate admin login for the designer.
    elsa.UseIdentity(identity =>
    {
        identity.TokenOptions = options => options.SigningKey = signingKey;

        if (useCustomAdmin)
        {
            var hashed = new Elsa.Identity.Services.DefaultSecretHasher().HashSecret(adminPass!);
            identity.UseConfigurationBasedUserProvider(o => o.Users.Add(new Elsa.Identity.Entities.User
            {
                Id = "admin",
                Name = adminUser!,
                HashedPassword = hashed.EncodeSecret(),
                HashedPasswordSalt = hashed.EncodeSalt(),
                Roles = new List<string> { "admin" },
            }));
            identity.UseConfigurationBasedRoleProvider(o => o.Roles.Add(new Elsa.Identity.Entities.Role
            {
                Id = "admin",
                Name = "admin",
                Permissions = new List<string> { "*" },
            }));
        }
        else
        {
            identity.UseAdminUserProvider();          // default admin / password
        }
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

    // Custom "Sync Customer" block, so the OM_CUSTOMER→FM_CUSTOMER logic can be
    // built/edited visually in the designer.
    elsa.AddActivity<ERP.Workflows.Studio.Activities.SyncCustomerActivity>();

    // Custom "Check Invoice Date" block, mirroring TRG_CHECK_INV_DATE:
    // validates OT_INVOICE_HEAD.INVH_DT is inside the company's current month.
    elsa.AddActivity<ERP.Workflows.Studio.Activities.CheckInvoiceDateActivity>();
});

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
