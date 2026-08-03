using Elsa.Studio.Core.BlazorServer.Extensions;
using Elsa.Studio.Dashboard.Extensions;
using Elsa.Studio.Extensions;
using Elsa.Studio.Login.BlazorServer.Extensions;
using Elsa.Studio.Login.Extensions;
using Elsa.Studio.Login.HttpMessageHandlers;
using Elsa.Studio.Models;
using Elsa.Studio.Shell.Extensions;
using Elsa.Studio.Workflows.Extensions;

// ─────────────────────────────────────────────────────────────────────────────
// Elsa Studio (Blazor Server) — the browser-based workflow designer.
//
// It talks to the Elsa Server API (ERP.Workflows.Studio, default :5099/elsa/api)
// with Elsa's own admin login. Nothing here touches the ERP or its JWT.
//
// Run order: start ERP.Workflows.Studio (the API) first, then this. Open the URL
// this listens on and log in with the Elsa admin (default admin / password).
// ─────────────────────────────────────────────────────────────────────────────

var builder = WebApplication.CreateBuilder(args);
// Serve Blazor framework + package static assets regardless of environment.
builder.WebHost.UseStaticWebAssets();

var backendUrl = builder.Configuration["Backend:Url"] ?? "http://localhost:5099/elsa/api";

builder.Services.AddRazorPages();
builder.Services.AddServerSideBlazor(o => o.DetailedErrors = true);

var backend = new BackendApiConfig
{
    ConfigureBackendOptions = options => options.Url = new Uri(backendUrl),
    // Attach the JWT (stored at login) to every API call — without this the
    // designer's requests go out unauthenticated and the server returns 401.
    ConfigureHttpClientBuilder = options => options.AuthenticationHandler = typeof(AuthenticatingApiHttpMessageHandler),
};

builder.Services.AddCore();
builder.Services.AddShell(_ => { });
builder.Services.AddRemoteBackend(backend);
builder.Services.AddLoginModule();
builder.Services.UseElsaIdentity();          // registers the Elsa-identity auth provider
builder.Services.AddDashboardModule();
builder.Services.AddWorkflowsModule();

// Ensure the JWT-attaching handler is resolvable by the backend HttpClient.
builder.Services.AddScoped<AuthenticatingApiHttpMessageHandler>();

var app = builder.Build();

app.UseStaticFiles();
app.UseRouting();
app.UseAntiforgery();
app.MapBlazorHub();
app.MapFallbackToPage("/_Host");

app.Run();
