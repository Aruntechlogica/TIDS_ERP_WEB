using System.Text.Json;
using Dapper;
using ERP.Application.Common.Interfaces;
using ERP.Persistence;
using ERP.Persistence.Services;
using Microsoft.EntityFrameworkCore;

namespace ERP.API.Metadata;

/// <summary>published | unchanged | rolledBack | invalid | notFound</summary>
public sealed record UiPublishResult(string Status, int? Version, IReadOnlyList<string> Errors, IReadOnlyList<string> Warnings);

/// <summary>One row of a screen's publish history.</summary>
public sealed class UiPublishedVersion
{
    public int Version { get; set; }
    public string Hash { get; set; } = "";
    [System.Text.Json.Serialization.JsonIgnore]
    public string ActiveYn { get; set; } = "N";
    public bool Active => ActiveYn == "Y";
    public string? Note { get; set; }
    public string? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; }
    public string? UpdatedBy { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public long Bytes { get; set; }
}

/// <summary>
/// Publish = compile the draft, store it as a new active version of the screen, and bump
/// UI_META_VERSION — all in one transaction, serialised by a row lock on UI_META_VERSION so two
/// admins publishing at once can't both become "active". Re-publishing an identical definition
/// is a no-op (same hash), so version numbers only move when something really changed.
/// </summary>
public sealed class UiPublisher
{
    private readonly ERPDbContext _db;
    private readonly ISqlQuery _sql;
    private readonly UiCompiler _compiler;
    private readonly MetadataStore _store;
    private readonly ILogger<UiPublisher> _log;

    public UiPublisher(ERPDbContext db, ISqlQuery sql, UiCompiler compiler, MetadataStore store, ILogger<UiPublisher> log)
    {
        _db = db;
        _sql = sql;
        _compiler = compiler;
        _store = store;
        _log = log;
    }

    public async Task<UiPublishResult> PublishAsync(string scrId, string? note, string? userId, CancellationToken ct)
    {
        var compiled = await _compiler.CompileAsync(scrId, ct);
        if (!compiled.Ok) return new UiPublishResult("invalid", null, compiled.Errors, compiled.Warnings);

        var json = JsonSerializer.Serialize(compiled.Definition, UiJson.Stored);
        var hash = UiJson.Hash(json);
        var uid = Uid(userId);

        await using (var tx = await _db.Database.BeginTransactionAsync(ct))
        {
            await _sql.QueryFirstOrDefaultAsync<long>(LockSql, ct: ct);
            var active = await _sql.QueryFirstOrDefaultAsync<ActiveRow>(ActiveSql, new { id = scrId }, ct);
            if (active is not null && active.Hash == hash)
                return new UiPublishResult("unchanged", active.Version, [], compiled.Warnings);

            var next = await _sql.ExecuteScalarAsync<int>(NextVersionSql, new { id = scrId }, ct);
            await _sql.ExecuteAsync(DeactivateSql, new { id = scrId, p_uid = uid }, ct);

            var p = new DynamicParameters();
            p.Add("id", scrId);
            p.Add("ver", next);
            p.Add("json", new OracleClobParameter(json));
            p.Add("hash", hash);
            p.Add("note", Trim(note, 250));
            p.Add("p_uid", uid);
            await _sql.ExecuteAsync(InsertSql, p, ct);
            await _sql.ExecuteAsync(BumpSql, ct: ct);
            await tx.CommitAsync(ct);

            _log.LogInformation("UI screen {Screen} published as v{Version} by {User}", scrId, next, uid);
            await RefreshThisNodeAsync();
            return new UiPublishResult("published", next, [], compiled.Warnings);
        }
    }

    /// <summary>Re-activates an earlier version. It is not re-validated against today's schema.</summary>
    public async Task<UiPublishResult> RollbackAsync(string scrId, int version, string? userId, CancellationToken ct)
    {
        var uid = Uid(userId);
        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        await _sql.QueryFirstOrDefaultAsync<long>(LockSql, ct: ct);
        var target = await _sql.QueryFirstOrDefaultAsync<ActiveRow>(VersionRowSql, new { id = scrId, ver = version }, ct);
        if (target is null) return new UiPublishResult("notFound", null, [$"screen '{scrId}' has no version {version}"], []);
        if (target.ActiveYn == "Y") return new UiPublishResult("unchanged", version, [], []);

        // Make sure this engine can still read that version before it goes live.
        var doc = await _sql.QueryWithLobsAsync<string>(VersionJsonSql,
            new Dictionary<string, object?> { ["id"] = scrId, ["ver"] = version }, ct);
        try { JsonSerializer.Deserialize<UiScreenDef>(doc[0], UiJson.Stored); }
        catch (JsonException ex)
        {
            return new UiPublishResult("invalid", null, [$"version {version} can't be read by this engine: {ex.Message}"], []);
        }

        await _sql.ExecuteAsync(DeactivateSql, new { id = scrId, p_uid = uid }, ct);
        await _sql.ExecuteAsync(ActivateSql, new { id = scrId, ver = version, p_uid = uid }, ct);
        await _sql.ExecuteAsync(BumpSql, ct: ct);
        await tx.CommitAsync(ct);

        _log.LogInformation("UI screen {Screen} rolled back to v{Version} by {User}", scrId, version, uid);
        await RefreshThisNodeAsync();
        return new UiPublishResult("rolledBack", version, [], [$"v{version} was not re-validated against the current schema — preview it"]);
    }

    public Task<IReadOnlyList<UiPublishedVersion>> HistoryAsync(string scrId, CancellationToken ct) =>
        _sql.QueryAsync<UiPublishedVersion>(HistorySql, new { id = scrId }, ct);

    // The publish is committed whatever happens here; if this refresh fails, the poller
    // brings this node along on its next tick.
    private async Task RefreshThisNodeAsync()
    {
        try { await _store.RefreshAsync(force: false, CancellationToken.None); }
        catch (Exception ex) { _log.LogWarning(ex, "Published, but the in-memory refresh failed; the poller will retry"); }
    }

    private static string? Uid(string? userId) => Trim(userId, 10);

    private static string? Trim(string? s, int max) => s is null ? null : s.Length <= max ? s : s[..max];

    private sealed class ActiveRow
    {
        public int Version { get; set; }
        public string Hash { get; set; } = "";
        public string ActiveYn { get; set; } = "N";
    }

    private const string LockSql = "SELECT MV_VERSION FROM UI_META_VERSION WHERE MV_ID = 1 FOR UPDATE";

    private const string ActiveSql = """
        SELECT PUB_VERSION AS Version, PUB_HASH AS Hash, PUB_ACTIVE AS ActiveYn
          FROM UI_PUBLISHED WHERE PUB_SCR_ID = :id AND PUB_ACTIVE = 'Y'
        """;

    private const string VersionRowSql = """
        SELECT PUB_VERSION AS Version, PUB_HASH AS Hash, PUB_ACTIVE AS ActiveYn
          FROM UI_PUBLISHED WHERE PUB_SCR_ID = :id AND PUB_VERSION = :ver
        """;

    private const string VersionJsonSql = "SELECT PUB_JSON FROM UI_PUBLISHED WHERE PUB_SCR_ID = :id AND PUB_VERSION = :ver";

    private const string NextVersionSql = "SELECT NVL(MAX(PUB_VERSION), 0) + 1 FROM UI_PUBLISHED WHERE PUB_SCR_ID = :id";

    private const string DeactivateSql = """
        UPDATE UI_PUBLISHED SET PUB_ACTIVE = 'N', PUB_UPD_UID = :p_uid, PUB_UPD_DT = SYSDATE
         WHERE PUB_SCR_ID = :id AND PUB_ACTIVE = 'Y'
        """;

    private const string ActivateSql = """
        UPDATE UI_PUBLISHED SET PUB_ACTIVE = 'Y', PUB_UPD_UID = :p_uid, PUB_UPD_DT = SYSDATE
         WHERE PUB_SCR_ID = :id AND PUB_VERSION = :ver
        """;

    private const string InsertSql = """
        INSERT INTO UI_PUBLISHED (PUB_SCR_ID, PUB_VERSION, PUB_JSON, PUB_HASH, PUB_ACTIVE, PUB_NOTE, PUB_CR_UID, PUB_CR_DT)
        VALUES (:id, :ver, :json, :hash, 'Y', :note, :p_uid, SYSDATE)
        """;

    private const string BumpSql = "UPDATE UI_META_VERSION SET MV_VERSION = MV_VERSION + 1, MV_UPD_DT = SYSDATE WHERE MV_ID = 1";

    private const string HistorySql = """
        SELECT PUB_VERSION AS Version, PUB_HASH AS Hash, PUB_ACTIVE AS ActiveYn,
               PUB_NOTE AS Note, PUB_CR_UID AS CreatedBy, PUB_CR_DT AS CreatedAt, PUB_UPD_UID AS UpdatedBy,
               PUB_UPD_DT AS UpdatedAt, DBMS_LOB.GETLENGTH(PUB_JSON) AS Bytes
          FROM UI_PUBLISHED WHERE PUB_SCR_ID = :id ORDER BY PUB_VERSION DESC
        """;
}
