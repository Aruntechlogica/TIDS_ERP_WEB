using ERP.Application;
using ERP.Persistence;
using ERP.Infrastructure;
using ERP.Modules.Sales.Infrastructure;
using ERP.Modules.Purchase.Infrastructure;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

// ── Register Clean Architecture Layers ──────────────────────
builder.Services.AddApplication();
builder.Services.AddPersistence(builder.Configuration);
builder.Services.AddInfrastructure(builder.Configuration);

// ── Register Modules ────────────────────────────────────────
builder.Services.AddSalesModule(builder.Configuration);
builder.Services.AddPurchaseModule(builder.Configuration);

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

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.UseCors("CorsPolicy");
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.Run();
