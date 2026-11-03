using ERP.Application;
using ERP.Persistence;
using ERP.Infrastructure;
using ERP.Modules.Sales.Infrastructure;
using ERP.Modules.Purchase.Infrastructure;
using ERP.API.Mcp;
using ERP.API.Metadata;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

// FastReport runs headless here (no GUI): WebMode suppresses designer/dialog UI so
// invoice PDFs render on the server. See InvoiceReportController.
FastReport.Utils.Config.WebMode = true;

// ── Register Clean Architecture Layers ──────────────────────
builder.Services.AddApplication();
builder.Services.AddPersistence(builder.Configuration);
builder.Services.AddInfrastructure(builder.Configuration);

// ── Register Modules ────────────────────────────────────────
builder.Services.AddSalesModule(builder.Configuration);
builder.Services.AddPurchaseModule(builder.Configuration);

// ── "Ask your ERP" — natural language over live data via a local LM Studio model ──
builder.Services.AddHttpClient("ai");
builder.Services.AddScoped<ERP.API.Ai.IAiAssistant, ERP.API.Ai.AiAssistant>();
builder.Services.AddScoped<ERP.API.Ai.IAiChat, ERP.API.Ai.AiChat>();

// ── Metadata-driven UI (docs/METADATA_UI_PLAN.md): published screens served from memory,
//    kept current by polling UI_META_VERSION (Metadata:PollSeconds). ──
builder.Services.AddUiMetadata(builder.Configuration);

// ── Response compression. The DB link is remote and every list/screen payload is JSON,
//    so shrinking responses is a cheap win for every page. Fastest level: the CPU cost of
//    better ratios isn't worth it on API-sized bodies. Applied to GET responses only (see
//    below), which keeps token-issuing POSTs (login, company select, WebAuthn) out of it. ──
builder.Services.AddResponseCompression(o =>
{
    o.EnableForHttps = true;
    o.Providers.Add<Microsoft.AspNetCore.ResponseCompression.BrotliCompressionProvider>();
    o.Providers.Add<Microsoft.AspNetCore.ResponseCompression.GzipCompressionProvider>();
});
builder.Services.Configure<Microsoft.AspNetCore.ResponseCompression.BrotliCompressionProviderOptions>(
    o => o.Level = System.IO.Compression.CompressionLevel.Fastest);
builder.Services.Configure<Microsoft.AspNetCore.ResponseCompression.GzipCompressionProviderOptions>(
    o => o.Level = System.IO.Compression.CompressionLevel.Fastest);

// ── MCP: lets an assistant create master records (e.g. a customer, by voice) ──
builder.Services.AddScoped<ERP.API.Masters.MasterMcpService>();

// ── MCP server (official ModelContextProtocol.AspNetCore SDK) ──
// Exposes the ERP tool surface (ErpMcpTools) at POST /mcp over Streamable HTTP so any
// MCP client — ChatGPT, Claude Desktop/Code — can call the tools. The AI client owns
// the conversation; we own the truth. Access is gated by a shared API key (Mcp:ApiKey),
// applied below with UseMcpApiKey.
builder.Services
    .AddMcpServer()
    .WithHttpTransport()
    .WithTools<ERP.API.Mcp.ErpMcpTools>();

// ── Passwordless sign-in (WebAuthn / Windows Hello face + fingerprint) ──
// ServerDomain/Origins must match the site the browser loads. WebAuthn requires HTTPS.
builder.Services.AddFido2(options =>
{
    options.ServerDomain = builder.Configuration["WebAuthn:ServerDomain"] ?? "localhost";
    options.ServerName = builder.Configuration["WebAuthn:ServerName"] ?? "TIDS ERP";
    options.Origins = (builder.Configuration.GetSection("WebAuthn:Origins").Get<string[]>()
                       ?? new[] { "https://localhost:5173" }).ToHashSet();
});

// WebAuthn challenges must survive the begin → complete round-trip.
// The frontend and API share a host and differ only by port, which is still
// "same-site", so Lax works — and unlike SameSite=None it does not require
// HTTPS. That lets face/fingerprint work on http://localhost during development.
builder.Services.AddDistributedMemoryCache();
builder.Services.AddSession(o =>
{
    o.IdleTimeout = TimeSpan.FromMinutes(5);
    o.Cookie.HttpOnly = true;
    o.Cookie.IsEssential = true;
    o.Cookie.SameSite = SameSiteMode.Lax;
    o.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
});

builder.Services.AddControllers(options =>
{
    var policy = new Microsoft.AspNetCore.Authorization.AuthorizationPolicyBuilder()
        .RequireAuthenticatedUser()
        .Build();
    options.Filters.Add(new Microsoft.AspNetCore.Mvc.Authorization.AuthorizeFilter(policy));
});

// Gate user- and permission-administration behind the IsSuperAdmin JWT claim.
builder.Services.AddAuthorizationBuilder()
    .AddPolicy("SuperAdmin", p => p.RequireClaim("IsSuperAdmin", "true"));

// ── OpenAPI / Scalar ──────────────────────────────────────────
builder.Services.AddOpenApi();

// ── CORS: origins come from Cors:AllowedOrigins in configuration ──
var allowedOrigins = builder.Configuration
    .GetSection("Cors:AllowedOrigins")
    .Get<string[]>() ?? Array.Empty<string>();

builder.Services.AddCors(options =>
    options.AddPolicy("CorsPolicy", p =>
        p.WithOrigins(allowedOrigins)
         .AllowAnyHeader()
         .AllowAnyMethod()
         .AllowCredentials()
         // Metadata screen definitions are revalidated by ETag; the browser can only read
         // it (and send it back as If-None-Match) when it is exposed cross-origin.
         .WithExposedHeaders("ETag")));

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

// GET only: compressing a response that carries a secret next to attacker-influenced input
// (BREACH) needs a token in the body, and tokens are only ever issued by POSTs.
app.UseWhen(ctx => HttpMethods.IsGet(ctx.Request.Method), branch => branch.UseResponseCompression());

// Swallow client-aborted requests globally. When the browser cancels
// (page refresh, navigation, unmount) ASP.NET propagates a
// CancellationToken; any in-flight DB read then throws
// OperationCanceledException (Oracle wraps it as ORA-01013).
// That's a benign cancellation, not a server error — 499 (client
// closed request) is written and the exception is not rethrown.
// NOTE: no `when` filter — a filter defers the catch, so VS's
// "break on user-unhandled" still stops on the throw before it
// decides the exception is caught. An unconditional catch is
// treated as user-handled and skipped.
app.Use(async (ctx, next) =>
{
    try { await next(); }
    catch (OperationCanceledException)
    {
        if (!ctx.Response.HasStarted) ctx.Response.StatusCode = 499;
    }
    catch (Exception ex) when (ex.GetType().FullName == "Oracle.ManagedDataAccess.Client.OracleException"
                               && ex.Message.Contains("ORA-01013"))
    {
        // Oracle sometimes surfaces the cancel as OracleException instead of
        // OperationCanceledException. Match by name so ERP.API doesn't need a
        // direct dependency on Oracle.ManagedDataAccess.
        if (!ctx.Response.HasStarted) ctx.Response.StatusCode = 499;
    }
});

// The built React app is copied into wwwroot by the deploy, so the UI and the API
// share one origin (http://192.168.20.80:5101 in the office, the public NAT port
// outside) and the frontend can call the API with relative /api URLs.
app.UseDefaultFiles();
app.UseStaticFiles();

app.UseCors("CorsPolicy");
app.UseSession();              // must precede auth — WebAuthn challenges live here
app.UseAuthentication();
app.UseAuthorization();

// Gate the MCP endpoint with the shared API key before anything handles it.
app.UseMcpApiKey("/mcp");

app.MapControllers();

// The MCP transport is guarded by a shared API key (?key=/X-API-Key), NOT OAuth.
// Web connector UIs (claude.ai / ChatGPT) probe OAuth discovery paths first and,
// if they get anything other than a clean 404, try Dynamic Client Registration and fail
// ("Couldn't register with the sign-in service"). Return 404 for everything under
// /.well-known — the plain forms and path-inserted ones like
// /.well-known/oauth-authorization-server/mcp — so they skip OAuth entirely and fall
// back to the key in the URL. Without this the React fallback below answers them
// with index.html and a 200.
app.Map("/.well-known/{**rest}", () => Results.NotFound()).AllowAnonymous();

// MCP server endpoint (Streamable HTTP, JSON-RPC). Auth is the API-key check above,
// not the ERP JWT, so allow anonymous at the framework level.
app.MapMcp("/mcp").AllowAnonymous();

// An /api URL no controller matched is a 404, not the React page with a 200 — otherwise
// a missing endpoint surfaces in the browser as "Unexpected token '<'" instead.
// Controller routes are more specific, so they always win over this catch-all.
app.Map("/api/{**rest}", () => Results.NotFound()).AllowAnonymous();

// Any other non-file URL (/login, /dashboard, ...) belongs to React Router.
app.MapFallbackToFile("index.html").AllowAnonymous();

app.Run();
