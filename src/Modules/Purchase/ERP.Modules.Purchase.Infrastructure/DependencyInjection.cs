using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace ERP.Modules.Purchase.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddPurchaseModule(this IServiceCollection services, IConfiguration configuration)
    {
        // Register Purchase module specific services, DbContexts, etc. here
        return services;
    }
}
