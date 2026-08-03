using Dapper;
using Elsa.Extensions;
using Elsa.Workflows;
using Elsa.Workflows.Attributes;
using Elsa.Workflows.Models;
using Microsoft.Extensions.Configuration;
using Oracle.ManagedDataAccess.Client;

namespace ERP.Workflows.Studio.Activities;

/// <summary>
/// Editable "trigger" block for the designer: writes a row to FM_CUSTOMER — the same
/// thing the Oracle OM_CUSTOMER_TRG01 trigger does. Drag it into a workflow, set the
/// fields, and it runs the INSERT/UPDATE/DELETE against the ERP's Oracle database
/// (connection from Erp:OracleConnectionString).
/// </summary>
[Activity("ERP", "Customer", "Insert / update / delete a row in FM_CUSTOMER (customer sync).")]
public class SyncCustomerActivity : CodeActivity
{
    [Input(Description = "Operation: INSERT, UPDATE or DELETE.")]
    public Input<string> Operation { get; set; } = default!;

    [Input(Description = "Customer code (CUST_CODE).")]
    public Input<string> CustomerCode { get; set; } = default!;

    [Input(Description = "Customer name (CUST_NAME).")]
    public Input<string?> CustomerName { get; set; } = default!;

    [Input(Description = "Short name (CUST_SHORT_NAME).")]
    public Input<string?> ShortName { get; set; } = default!;

    [Input(Description = "Main account code (CUST_MAIN_ACNT_CODE).")]
    public Input<string?> MainAccountCode { get; set; } = default!;

    [Input(Description = "VAT number (CUST_VAT_NO).")]
    public Input<string?> VatNo { get; set; } = default!;

    protected override async ValueTask ExecuteAsync(ActivityExecutionContext context)
    {
        var config = context.GetRequiredService<IConfiguration>();
        var connStr = config["Erp:OracleConnectionString"];
        if (string.IsNullOrWhiteSpace(connStr))
            throw new InvalidOperationException("Erp:OracleConnectionString is not configured on the Studio server.");

        var op = (context.Get(Operation) ?? "").Trim().ToUpperInvariant();
        var code = context.Get(CustomerCode);
        var name = context.Get(CustomerName);
        var shortName = context.Get(ShortName);
        var mainAcnt = context.Get(MainAccountCode);
        var vatNo = context.Get(VatNo);
        var ct = context.CancellationToken;

        await using var conn = new OracleConnection(connStr);
        await conn.OpenAsync(ct);

        switch (op)
        {
            case "INSERT":
                await conn.ExecuteAsync(new CommandDefinition(
                    "INSERT INTO FM_CUSTOMER (CUST_CODE, CUST_NAME, CUST_SHORT_NAME, CUST_MAIN_ACNT_CODE, CUST_VAT_NO) " +
                    "VALUES (:code, :name, :shortName, :mainAcnt, :vatNo)",
                    new { code, name, shortName, mainAcnt, vatNo }, cancellationToken: ct));
                break;

            case "UPDATE":
                await conn.ExecuteAsync(new CommandDefinition(
                    "UPDATE FM_CUSTOMER SET CUST_NAME = :name, CUST_SHORT_NAME = :shortName, " +
                    "CUST_MAIN_ACNT_CODE = :mainAcnt, CUST_VAT_NO = :vatNo WHERE CUST_CODE = :code",
                    new { code, name, shortName, mainAcnt, vatNo }, cancellationToken: ct));
                break;

            case "DELETE":
                await conn.ExecuteAsync(new CommandDefinition(
                    "DELETE FROM FM_CUSTOMER WHERE CUST_CODE = :code", new { code }, cancellationToken: ct));
                break;

            default:
                throw new InvalidOperationException($"Unknown operation '{op}'. Use INSERT, UPDATE or DELETE.");
        }
    }
}
