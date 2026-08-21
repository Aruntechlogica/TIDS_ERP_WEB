using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace ERP.Application.Common.Interfaces;

/// <summary>
/// Raw SQL access via Dapper for the cases EF Core handles badly — legacy Oracle
/// SQL (CONNECT BY, packages), heavy reports, and multi-table projections.
///
/// It runs on the SAME connection as <see cref="IApplicationDbContext"/>, so it
/// shares EF's connection and joins any transaction EF already has open.
///
/// Always pass values as parameters (`new { Id = id }`), never string
/// concatenation — the ERP is Oracle-backed and SQL injection is real.
/// </summary>
public interface ISqlQuery
{
    /// <summary>Rows matching the query.</summary>
    Task<IReadOnlyList<T>> QueryAsync<T>(string sql, object? param = null, CancellationToken ct = default);

    /// <summary>First row, or default when there are none.</summary>
    Task<T?> QueryFirstOrDefaultAsync<T>(string sql, object? param = null, CancellationToken ct = default);

    /// <summary>A single scalar value (COUNT, SUM, …).</summary>
    Task<T?> ExecuteScalarAsync<T>(string sql, object? param = null, CancellationToken ct = default);

    /// <summary>Rows affected by an INSERT/UPDATE/DELETE or a PL/SQL block.</summary>
    Task<int> ExecuteAsync(string sql, object? param = null, CancellationToken ct = default);

    /// <summary>
    /// Run a SELECT and return the whole result as an ADO.NET <see cref="System.Data.DataTable"/>.
    /// Used to feed report engines (FastReport) that bind to a DataTable in code.
    /// </summary>
    Task<System.Data.DataTable> QueryDataTableAsync(string sql, object? param = null, CancellationToken ct = default);

    /// <summary>
    /// Generate the next document number for a company/transaction by calling the
    /// legacy O_GEN_DOC_NO procedure (IN OUT P_DOC_NO), resolved against the
    /// connecting user's schema (override with "Oracle:Schema"). Runs on the same
    /// connection/transaction as EF, so the number is allocated within the
    /// invoice's save.
    /// </summary>
    Task<long> GenDocNoAsync(string compCode, string txnCode, CancellationToken ct = default);
}
