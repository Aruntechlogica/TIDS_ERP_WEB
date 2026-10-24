using System.Collections.Frozen;
using System.Text.Json;
using ERP.Application.Common.Interfaces;

namespace ERP.API.Metadata;

/// <summary>One active published screen, as held in memory.</summary>
public sealed record PublishedScreen(string Id, int Version, string Hash, DateTime ActivatedAt, UiScreenDef Def)
{
    /// <summary>Override scopes this screen actually uses — the resolver keys its cache on only these.</summary>
    public IReadOnlySet<string> ScopesUsed { get; } = Def.Overrides.Select(o => o.Scope).ToHashSet(StringComparer.Ordinal);
}

/// <summary>A menu and the published screen (+ link params) it opens.</summary>
public sealed record MenuTarget(PublishedScreen Screen, UiMenuLink Link);

/// <summary>
/// Every active published screen, in memory. The hot path (serving a screen definition)
/// reads only from here — zero database calls. <see cref="RefreshAsync"/> keeps it current:
/// it reads the one-row UI_META_VERSION and, only when that moved, the small list of active
/// (screen, version, hash) heads, then fetches just the screens that changed — all LOBs in
/// one round trip. The snapshot is immutable and swapped atomically, so readers never lock.
/// </summary>
public sealed class MetadataStore
{
    private sealed record Snapshot(
        long MetaVersion,
        FrozenDictionary<string, PublishedScreen> Screens,
        FrozenDictionary<string, MenuTarget> Menus,
        bool Loaded);

    private static readonly Snapshot Empty = new(-1, FrozenDictionary<string, PublishedScreen>.Empty,
        FrozenDictionary<string, MenuTarget>.Empty, false);

    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<MetadataStore> _log;
    private readonly SemaphoreSlim _gate = new(1, 1);
    private volatile Snapshot _snap = Empty;
    private long _dbReads;
    private long _served;

    public MetadataStore(IServiceScopeFactory scopes, ILogger<MetadataStore> log)
    {
        _scopes = scopes;
        _log = log;
    }

    public long MetaVersion => _snap.MetaVersion;
    public bool Loaded => _snap.Loaded;
    public IReadOnlyCollection<PublishedScreen> Screens => _snap.Screens.Values;
    public int MenuCount => _snap.Menus.Count;

    /// <summary>Metadata queries run against the database since startup (polls + loads).</summary>
    public long DbReads => Interlocked.Read(ref _dbReads);

    /// <summary>Screen definitions served from memory since startup.</summary>
    public long Served => Interlocked.Read(ref _served);

    public DateTime? LastPollUtc { get; private set; }
    public DateTime? LastChangeUtc { get; private set; }
    public string? LastError { get; private set; }

    public bool TryGet(string scrId, out PublishedScreen screen) => _snap.Screens.TryGetValue(scrId, out screen!);

    public bool TryGetByMenu(string menuId, out MenuTarget target) => _snap.Menus.TryGetValue(menuId, out target!);

    public void CountServed() => Interlocked.Increment(ref _served);

    /// <summary>First request after startup can arrive before the poller's first load.</summary>
    public Task EnsureLoadedAsync(CancellationToken ct) => _snap.Loaded ? Task.CompletedTask : RefreshAsync(force: false, ct);

    /// <summary>Returns true when the snapshot changed.</summary>
    public async Task<bool> RefreshAsync(bool force = false, CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try
        {
            using var scope = _scopes.CreateScope();
            var sql = scope.ServiceProvider.GetRequiredService<ISqlQuery>();
            var current = _snap;

            // Version first, heads second: a publish landing in between is simply picked up
            // again on the next poll (its version will differ), never missed.
            var version = await sql.ExecuteScalarAsync<long>(VersionSql, ct: ct);
            Interlocked.Increment(ref _dbReads);
            LastPollUtc = DateTime.UtcNow;
            if (!force && current.Loaded && version == current.MetaVersion)
            {
                LastError = null;
                return false;
            }

            var heads = await sql.QueryAsync<HeadRow>(HeadsSql, ct: ct);
            Interlocked.Increment(ref _dbReads);
            var stale = heads
                .Where(h => !current.Screens.TryGetValue(h.ScrId, out var s) || s.Version != h.Version || s.Hash != h.Hash)
                .Select(h => h.ScrId).ToList();

            var loaded = new Dictionary<string, PublishedScreen>(StringComparer.Ordinal);
            if (stale.Count > 0)
            {
                foreach (var doc in await LoadDocsAsync(sql, stale, current.Loaded, ct))
                {
                    var head = heads.First(h => h.ScrId == doc.ScrId);
                    var screen = Deserialize(doc, head.ActivatedAt);
                    if (screen is not null) loaded[doc.ScrId] = screen;
                }
            }

            // Keep what's unchanged, replace what changed, drop what is no longer active.
            // A screen whose new version fails to load keeps serving its previous version.
            var screens = new Dictionary<string, PublishedScreen>(StringComparer.Ordinal);
            foreach (var h in heads)
            {
                if (loaded.TryGetValue(h.ScrId, out var fresh)) screens[h.ScrId] = fresh;
                else if (current.Screens.TryGetValue(h.ScrId, out var old)) screens[h.ScrId] = old;
            }

            // A menu re-pointed to another screen can briefly be claimed by two snapshots
            // (the old screen not yet republished): the most recently activated one wins.
            var menus = new Dictionary<string, MenuTarget>(StringComparer.Ordinal);
            foreach (var s in screens.Values.OrderBy(s => s.ActivatedAt))
                foreach (var link in s.Def.Menus)
                    menus[link.MenuId] = new MenuTarget(s, link);

            _snap = new Snapshot(version, screens.ToFrozenDictionary(StringComparer.Ordinal),
                menus.ToFrozenDictionary(StringComparer.Ordinal), true);
            LastChangeUtc = DateTime.UtcNow;
            LastError = null;
            _log.LogInformation("UI metadata v{Version}: {Count} screen(s) active, {Loaded} (re)loaded", version, screens.Count, loaded.Count);
            return true;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            if (LastError != ex.Message)
            {
                if (ex.Message.Contains("ORA-00942"))
                    _log.LogWarning("UI metadata tables are not installed in this schema (run db/ui/*.sql); metadata screens are unavailable");
                else
                    _log.LogWarning(ex, "UI metadata refresh failed; still serving metadata v{Version}", _snap.MetaVersion);
            }
            LastError = ex.Message;
            throw;
        }
        finally
        {
            _gate.Release();
        }
    }

    private async Task<IReadOnlyList<DocRow>> LoadDocsAsync(ISqlQuery sql, List<string> ids, bool incremental, CancellationToken ct)
    {
        Interlocked.Increment(ref _dbReads);
        // First load (or a mass change): one query for everything. Otherwise only the changed
        // ids — bind names are generated here, values are bound, so nothing is concatenated in.
        if (!incremental || ids.Count > 200)
            return await sql.QueryWithLobsAsync<DocRow>(AllDocsSql, ct: ct);

        var binds = ids.Select((id, i) => (Name: $"p{i}", Id: id)).ToList();
        var sqlText = $"{AllDocsSql} AND PUB_SCR_ID IN ({string.Join(", ", binds.Select(b => ":" + b.Name))})";
        return await sql.QueryWithLobsAsync<DocRow>(sqlText, binds.ToDictionary(b => b.Name, b => (object?)b.Id), ct);
    }

    private PublishedScreen? Deserialize(DocRow doc, DateTime activatedAt)
    {
        try
        {
            var def = JsonSerializer.Deserialize<UiScreenDef>(doc.Json, UiJson.Stored)
                      ?? throw new JsonException("empty document");
            // The hash drives every ETag, so trust what we actually loaded over the stored value
            // (they only differ if someone edited PUB_JSON by hand).
            var hash = UiJson.Hash(doc.Json);
            if (hash != doc.Hash)
                _log.LogWarning("UI_PUBLISHED {Screen} v{Version}: PUB_HASH does not match PUB_JSON (edited by hand?)", doc.ScrId, doc.Version);
            return new PublishedScreen(doc.ScrId, doc.Version, hash, activatedAt, def);
        }
        catch (JsonException ex)
        {
            _log.LogError(ex, "UI_PUBLISHED {Screen} v{Version} can't be read; keeping the previous version", doc.ScrId, doc.Version);
            return null;
        }
    }

    private sealed class HeadRow
    {
        public string ScrId { get; set; } = "";
        public int Version { get; set; }
        public string Hash { get; set; } = "";
        public DateTime ActivatedAt { get; set; }
    }

    private sealed class DocRow
    {
        public string ScrId { get; set; } = "";
        public int Version { get; set; }
        public string Hash { get; set; } = "";
        public string Json { get; set; } = "";
    }

    private const string VersionSql = "SELECT MV_VERSION FROM UI_META_VERSION WHERE MV_ID = 1";

    private const string HeadsSql = """
        SELECT PUB_SCR_ID AS ScrId, PUB_VERSION AS Version, PUB_HASH AS Hash, NVL(PUB_UPD_DT, PUB_CR_DT) AS ActivatedAt
          FROM UI_PUBLISHED WHERE PUB_ACTIVE = 'Y'
        """;

    private const string AllDocsSql = """
        SELECT PUB_SCR_ID AS ScrId, PUB_VERSION AS Version, PUB_HASH AS Hash, PUB_JSON AS Json
          FROM UI_PUBLISHED WHERE PUB_ACTIVE = 'Y'
        """;
}
