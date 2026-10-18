using System.Data;
using System.Data.Common;
using Dapper;
using Oracle.ManagedDataAccess.Client;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Configuration;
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
    // Schema owning the legacy packages/procedures. Each ERP schema (ERPTIDS,
    // ERPTRAIN, …) owns its own copy, so by default we call unqualified and let
    // Oracle resolve against the connecting user's schema. Set "Oracle:Schema"
    // in configuration only when the app connects as a different user that must
    // reach another schema's copy (via an explicit grant).
    private readonly string _schemaPrefix;

    public DapperSqlQuery(ERPDbContext context, IConfiguration config)
    {
        _context = context;
        var schema = config["Oracle:Schema"]?.Trim();
        _schemaPrefix = string.IsNullOrEmpty(schema) ? string.Empty : $"{schema}.";
    }

    public async Task<IReadOnlyList<T>> QueryAsync<T>(string sql, object? param = null, CancellationToken ct = default)
        => await RunAsync(async (conn, tx) =>
            (IReadOnlyList<T>)(await conn.QueryAsync<T>(Cmd(sql, param, tx, ct))).AsList(), ct);

    public Task<IReadOnlyList<T>> QueryWithLobsAsync<T>(string sql, IReadOnlyDictionary<string, object?>? param = null, CancellationToken ct = default)
        => RunAsync(async (conn, tx) =>
        {
            // Dapper can't set provider-specific command options, so build the command
            // ourselves and let Dapper only map the rows.
            using var cmd = ((DbConnection)conn).CreateCommand();
            cmd.CommandText = sql;
            cmd.Transaction = tx as DbTransaction;
            if (cmd is OracleCommand oracle)
            {
                oracle.BindByName = true;
                oracle.InitialLOBFetchSize = -1;   // whole LOB with its row: no per-LOB round trip
            }
            foreach (var (name, value) in param ?? new Dictionary<string, object?>())
            {
                var p = cmd.CreateParameter();
                p.ParameterName = name;
                p.Value = value ?? DBNull.Value;
                cmd.Parameters.Add(p);
            }

            await using var reader = await cmd.ExecuteReaderAsync(ct);
            // Untyped parser + cast: the typed GetRowParser<T> throws InvalidCastException for
            // scalar T (e.g. a single string column); this form works for classes and scalars.
            var parse = reader.GetRowParser(typeof(T));
            var rows = new List<T>();
            while (await reader.ReadAsync(ct)) rows.Add((T)parse(reader));
            return (IReadOnlyList<T>)rows;
        }, ct);

    public Task<T?> QueryFirstOrDefaultAsync<T>(string sql, object? param = null, CancellationToken ct = default)
        => RunAsync((conn, tx) => conn.QueryFirstOrDefaultAsync<T>(Cmd(sql, param, tx, ct)), ct);

    public Task<T?> ExecuteScalarAsync<T>(string sql, object? param = null, CancellationToken ct = default)
        => RunAsync((conn, tx) => conn.ExecuteScalarAsync<T>(Cmd(sql, param, tx, ct)), ct);

    public Task<int> ExecuteAsync(string sql, object? param = null, CancellationToken ct = default)
        => RunAsync((conn, tx) => conn.ExecuteAsync(Cmd(sql, param, tx, ct)), ct);

    public Task<DataTable> QueryDataTableAsync(string sql, object? param = null, CancellationToken ct = default)
        => RunAsync(async (conn, tx) =>
        {
            using var reader = await conn.ExecuteReaderAsync(Cmd(sql, param, tx, ct));
            var table = new DataTable();
            table.Load(reader);
            return table;
        }, ct);

    public Task<long> GenDocNoAsync(string compCode, string txnCode, CancellationToken ct = default)
        => RunAsync(async (conn, tx) =>
        {
            var p = new DynamicParameters();
            p.Add("P_COMP_CODE", compCode);
            p.Add("P_TXN_CODE", txnCode);
            p.Add("P_DOC_NO", 0m, DbType.Decimal, ParameterDirection.InputOutput);
            await conn.ExecuteAsync(new CommandDefinition(
                $"BEGIN {_schemaPrefix}O_GEN_DOC_NO(:P_COMP_CODE, :P_TXN_CODE, :P_DOC_NO); END;",
                p, transaction: tx, cancellationToken: ct));
            return (long)p.Get<decimal>("P_DOC_NO");
        }, ct);

    private static CommandDefinition Cmd(string sql, object? param, IDbTransaction? tx, CancellationToken ct)
        => new(sql, param, transaction: tx, cancellationToken: ct);

    /// <summary>
    /// Opens the EF connection through EF's own API, runs the query, and only
    /// closes it again if we were the ones who opened it — otherwise we'd close
    /// a connection EF is still using.
    ///
    /// If the caller's CancellationToken fires (browser refresh / navigation),
    /// Oracle raises ORA-01013 either as OperationCanceledException or as a
    /// bare OracleException. Both are normalised to OperationCanceledException
    /// here so upstream code sees a single cancellation shape and Visual
    /// Studio's "break on user-unhandled" doesn't stop for the Oracle throw.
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
        catch (Exception ex) when (
            ct.IsCancellationRequested &&
            (ex is OperationCanceledException ||
             (ex.GetType().FullName == "Oracle.ManagedDataAccess.Client.OracleException"
              && ex.Message.Contains("ORA-01013"))))
        {
            throw new OperationCanceledException("Request cancelled by client.", ex, ct);
        }
        finally
        {
            try { if (weOpened) await _context.Database.CloseConnectionAsync(); }
            catch { /* connection may already be closed on cancel */ }
        }
    }
}
