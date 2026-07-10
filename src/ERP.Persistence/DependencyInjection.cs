using System;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ERP.Application.Common.Interfaces;
using ERP.Identity;
using ERP.Persistence.Services;
using ERP.Persistence.MultiTenancy;

namespace ERP.Persistence;

public static class DependencyInjection
{
    public static IServiceCollection AddPersistence(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection");

        // Multi-tenancy switch: VPD/RLS mode when enabled, plain DB when not.
        var tenancyOptions = new MultiTenancyOptions();
        configuration.GetSection(MultiTenancyOptions.SectionName).Bind(tenancyOptions);
        services.AddSingleton(tenancyOptions);
        services.AddScoped<TenantConnectionInterceptor>();

        services.AddDbContext<ERPDbContext>((sp, options) =>
            options.UseOracle(
                connectionString,
                b => b.MigrationsAssembly(typeof(ERPDbContext).Assembly.FullName))
                   .AddInterceptors(sp.GetRequiredService<TenantConnectionInterceptor>()));

        // Bind IApplicationDbContext interface to ERPDbContext
        services.AddScoped<IApplicationDbContext>(provider => provider.GetRequiredService<ERPDbContext>());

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
