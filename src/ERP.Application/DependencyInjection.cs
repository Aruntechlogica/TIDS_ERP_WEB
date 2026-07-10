using System.Reflection;
using Microsoft.Extensions.DependencyInjection;
using FluentValidation;

namespace ERP.Application;

public static class DependencyInjection
{
    /// <summary>
    /// Registers all application layer services, including MediatR handlers and validators.
    /// </summary>
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        var assembly = Assembly.GetExecutingAssembly();

        // Register MediatR
        services.AddMediatR(cfg => {
            cfg.RegisterServicesFromAssembly(assembly);
        });

        // Register FluentValidation
        services.AddValidatorsFromAssembly(assembly);

        return services;
    }
}
