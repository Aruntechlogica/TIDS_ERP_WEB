using System;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ERP.Application.Common.Interfaces;
using ERP.Identity;
using ERP.Persistence.Services;

namespace ERP.Persistence;

public static class DependencyInjection
{
    public static IServiceCollection AddPersistence(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection");

        services.AddDbContext<ERPDbContext>(options =>
            options.UseOracle(
                connectionString,
                b => b.MigrationsAssembly(typeof(ERPDbContext).Assembly.FullName)));

        // Bind IApplicationDbContext interface to ERPDbContext
        services.AddScoped<IApplicationDbContext>(provider => provider.GetRequiredService<ERPDbContext>());

        // Dapper for raw SQL — runs on the EF connection so it shares the same
        // connection and any open transaction.
        services.AddScoped<ISqlQuery, DapperSqlQuery>();

        // Wire ASP.NET Identity EF Core stores to our DbContext (avoids circular reference from ERP.Identity)
        services.AddIdentityCore<ApplicationUser>(options =>
        {
            options.Password.RequireDigit = true;
            options.Password.RequireLowercase = true;
            options.Password.RequireUppercase = true;
            options.Password.RequireNonAlphanumeric = true;
            options.Password.RequiredLength = 8;
            options.User.RequireUniqueEmail = true;
        })
        .AddRoles<IdentityRole<Guid>>()
        .AddEntityFrameworkStores<ERPDbContext>()
        .AddDefaultTokenProviders();

        // Register IdentityService (lives here to use ERPDbContext directly)
        services.AddScoped<IIdentityService, IdentityService>();

        return services;
    }
}
