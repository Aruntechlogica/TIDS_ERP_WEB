using System.Data;
using Dapper;
using Oracle.ManagedDataAccess.Client;

namespace ERP.Persistence.Services;

/// <summary>
/// Binds a string as an Oracle CLOB in a Dapper call. A plain string parameter is bound
/// as VARCHAR2, which Oracle rejects for SQL statements once the value passes 4000 bytes
/// (ORA-01461) — so large text such as compiled UI metadata must go through this.
/// Pass it as a value in <see cref="DynamicParameters"/>: <c>p.Add("json", new OracleClobParameter(text))</c>.
/// </summary>
public sealed class OracleClobParameter : SqlMapper.ICustomQueryParameter
{
    private readonly string? _value;

    public OracleClobParameter(string? value) => _value = value;

    public void AddParameter(IDbCommand command, string name) =>
        command.Parameters.Add(new OracleParameter(name, OracleDbType.Clob)
        {
            Value = (object?)_value ?? DBNull.Value,
        });
}
