using System.Data;
using Dapper;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using ERP.Application.Common.Interfaces;

namespace ERP.Persistence.Services;

/// <summary>
/// Dapper over the EF Core connection.
///
/// Why not a fresh connection? Reusing EF's avoids opening a second Oracle
/// connection per request, and lets these queries join a transaction EF already
/// has open — so they see uncommitted writes and roll back with everything else.
/// </summary>
public class DapperSqlQuery : ISqlQuery
{
    private readonly ERPDbContext _context;

    public DapperSqlQuery(ERPDbContext context) => _context = context;

    public async Task<IReadOnlyList<T>> QueryAsync<T>(string sql, object? param = null, CancellationToken ct = default)
        => await RunAsync(async (conn, tx) =>
            (IReadOnlyList<T>)(await conn.QueryAsync<T>(Cmd(sql, param, tx, ct))).AsList(), ct);

    public Task<T?> QueryFirstOrDefaultAsync<T>(string sql, object? param = null, CancellationToken ct = default)
        => RunAsync((conn, tx) => conn.QueryFirstOrDefaultAsync<T>(Cmd(sql, param, tx, ct)), ct);

    public Task<T?> ExecuteScalarAsync<T>(string sql, object? param = null, CancellationToken ct = default)
        => RunAsync((conn, tx) => conn.ExecuteScalarAsync<T>(Cmd(sql, param, tx, ct)), ct);

    public Task<int> ExecuteAsync(string sql, object? param = null, CancellationToken ct = default)
        => RunAsync((conn, tx) => conn.ExecuteAsync(Cmd(sql, param, tx, ct)), ct);

    private static CommandDefinition Cmd(string sql, object? param, IDbTransaction? tx, CancellationToken ct)
        => new(sql, param, transaction: tx, cancellationToken: ct);

    /// <summary>
    /// Opens the EF connection through EF's own API, runs the query, and only
    /// closes it again if we were the ones who opened it — otherwise we'd close
    /// a connection EF is still using.
    /// </summary>
    private async Task<TResult> RunAsync<TResult>(
        Func<IDbConnection, IDbTransaction?, Task<TResult>> run, CancellationToken ct)
    {
        var conn = _context.Database.GetDbConnection();
        var weOpened = conn.State != ConnectionState.Open;

        if (weOpened)
            await _context.Database.OpenConnectionAsync(ct);

        try
        {
            // Join any transaction EF already has open, so reads see uncommitted writes.
            var tx = _context.Database.CurrentTransaction?.GetDbTransaction();
            return await run(conn, tx);
        }
        finally
        {
            if (weOpened) await _context.Database.CloseConnectionAsync();
        }
    }
}
