namespace ERP.API.Metadata;

public static class MetadataServiceCollectionExtensions
{
    /// <summary>
    /// Metadata-driven UI: the in-memory published-screen store (+ its poller), the override
    /// resolver, and the admin-time compiler / publisher. Metadata:Enabled = false skips the
    /// poller (e.g. a schema without the UI_* tables); the store then loads on first request.
    /// </summary>
    public static IServiceCollection AddUiMetadata(this IServiceCollection services, IConfiguration config)
    {
        services.AddMemoryCache();
        services.AddSingleton<MetadataStore>();
        services.AddSingleton<UiResolver>();
        services.AddSingleton<UiTableDictionary>();   // the Oracle data dictionary, cached briefly (Phase 6)
        services.AddScoped<UiCompiler>();
        services.AddScoped<UiPublisher>();
        services.AddScoped<UiDataEngine>();
        // Server hooks a screen may name in SCR_HOOK. Register new ones here.
        services.AddSingleton<IScreenHook, ItemCodeHook>();
        services.AddSingleton<IScreenHook, MrvHook>();
        services.AddSingleton<IScreenHook, SalesOrderHook>();
        services.AddSingleton<IScreenHook, SalesReturnHook>();
        services.AddSingleton<IScreenHook, InvoiceHook>();
        services.AddSingleton<IScreenHook, PurchaseOrderHook>();
        services.AddSingleton<IScreenHook, PurchaseReturnHook>();
        services.AddSingleton<IScreenHook, TemplateLinesHook>();
        if (config.GetValue("Metadata:Enabled", true))
            services.AddHostedService<MetadataPoller>();
        return services;
    }
}
