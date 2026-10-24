namespace ERP.API.Metadata;

/// <summary>
/// Keeps <see cref="MetadataStore"/> in step with the database: loads it at startup, then
/// polls UI_META_VERSION every Metadata:PollSeconds (default 15). One tiny query per node per
/// interval, regardless of how many users are on — the push-free option, since the schema has
/// no CHANGE NOTIFICATION privilege. The node that runs a Publish refreshes itself at once;
/// this is what brings every other node along.
/// </summary>
public sealed class MetadataPoller : BackgroundService
{
    private readonly MetadataStore _store;
    private readonly TimeSpan _period;

    public MetadataPoller(MetadataStore store, IConfiguration config)
    {
        _store = store;
        _period = TimeSpan.FromSeconds(Math.Clamp(config.GetValue("Metadata:PollSeconds", 15), 2, 3600));
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(_period);
        do
        {
            try { await _store.RefreshAsync(force: false, stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception) { /* logged (once per distinct error) by the store; try again next tick */ }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
