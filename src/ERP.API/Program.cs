using ERP.Application;
using ERP.Persistence;
using ERP.Infrastructure;
using ERP.Modules.Sales.Infrastructure;
using ERP.Modules.Purchase.Infrastructure;
using ERP.Workflows;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

// ── Register Clean Architecture Layers ──────────────────────
builder.Services.AddApplication();
builder.Services.AddPersistence(builder.Configuration);
builder.Services.AddInfrastructure(builder.Configuration);

// ── Register Modules ────────────────────────────────────────
builder.Services.AddSalesModule(builder.Configuration);
builder.Services.AddPurchaseModule(builder.Configuration);

// ── Workflow engine (Elsa) — isolated, persists to its own SQLite store ──
builder.Services.AddErpWorkflows(builder.Configuration);

// ── "Ask your ERP" — natural language over live data via a local LM Studio model ──
builder.Services.AddHttpClient("ai");
builder.Services.AddScoped<ERP.API.Ai.IAiAssistant, ERP.API.Ai.AiAssistant>();
builder.Services.AddScoped<ERP.API.Ai.IAiChat, ERP.API.Ai.AiChat>();

// ── MCP: lets an assistant create master records (e.g. a customer, by voice) ──
builder.Services.AddScoped<ERP.API.Masters.MasterMcpService>();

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
         .AllowCredentials()));

var app = builder.Build();

// Ensure the Approval Center's SQLite store exists.
// Never fatal: if the store can't be created (e.g. the IIS app pool identity has
// no write access to the site folder), log it and carry on — the Approval Center
// is one feature and must not take down login and the rest of the ERP.
try
{
    await app.Services.InitApprovalsStoreAsync();
}
catch (Exception ex)
{
    app.Logger.LogError(ex, "Approval Center store could not be initialised. " +
        "The rest of the API will still run; check write permissions on the site folder " +
        "or set ConnectionStrings:ApprovalsDb to a writable path.");
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.UseCors("CorsPolicy");
app.UseSession();              // must precede auth — WebAuthn challenges live here
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.Run();
