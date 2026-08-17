using Dapper;
using Elsa.Extensions;
using Elsa.Workflows;
using Elsa.Workflows.Attributes;
using Elsa.Workflows.Models;
using Microsoft.Extensions.Configuration;
using Oracle.ManagedDataAccess.Client;

namespace ERP.Workflows.Studio.Activities;

/// <summary>
/// Faithful reproduction of the Oracle trigger TRG_CHECK_INV_DATE (BEFORE INSERT
/// ON OT_INVOICE_HEAD) as an editable designer block. This is a VALIDATION block:
/// it does not write data, it throws to block the insert — the app-layer
/// equivalent of RAISE_APPLICATION_ERROR.
///
///   1. Looks up the company's current accounting month (para_code = 'CPMTH')
///      in OM_COMP_PARAMETER, then builds the valid range:
///         start = 1st day of that month
///         end   = last day of that month + 2 days
///   2. If INVH_DT is NOT within [start, end] → throw "Sales date must be in the
///      Current month".
///   3. If INVH_STATUS = 0 → throw "Cancelation Not Allowed".
///
/// Runs against the ERP Oracle DB (Erp:OracleConnectionString).
/// </summary>
[Activity("ERP", "Invoice", "Validate an invoice date is in the current accounting month (exact TRG_CHECK_INV_DATE logic).")]
public class CheckInvoiceDateActivity : CodeActivity
{
    [Input(Description = "INVH_COMP_CODE — company code used to look up the current month.")]
    public Input<string> CompanyCode { get; set; } = default!;

    [Input(Description = "INVH_DT — the invoice/sales date to validate.")]
    public Input<DateTime> InvoiceDate { get; set; } = default!;

    [Input(Description = "INVH_STATUS — if 0, cancellation is not allowed.")]
    public Input<int> Status { get; set; } = default!;

    protected override async ValueTask ExecuteAsync(ActivityExecutionContext context)
    {
        var config = context.GetRequiredService<IConfiguration>();
        var connStr = config["Erp:OracleConnectionString"];
        if (string.IsNullOrWhiteSpace(connStr))
            throw new InvalidOperationException("Erp:OracleConnectionString is not configured on the Studio server.");

        var compCode = context.Get(CompanyCode);
        var invDate = context.Get(InvoiceDate).Date;
        var status = context.Get(Status);
        var ct = context.CancellationToken;

        await using var conn = new OracleConnection(connStr);
        await conn.OpenAsync(ct);

        // SELECT TO_DATE(para_value,'YYYYMM'),
        //        LAST_DAY(TO_DATE(para_value,'YYYYMM')) + 2
        // INTO VSTRDT, VENDDT
        // FROM OM_COMP_PARAMETER
        // WHERE para_comp_code = :comp AND para_code = 'CPMTH'
        const string lookupSql =
            "SELECT TO_DATE(para_value, 'YYYYMM') AS VSTRDT, " +
            "       LAST_DAY(TO_DATE(para_value, 'YYYYMM')) + 2 AS VENDDT " +
            "FROM OM_COMP_PARAMETER " +
            "WHERE para_comp_code = :comp AND para_code = 'CPMTH'";

        var range = await conn.QuerySingleOrDefaultAsync<(DateTime VStrDt, DateTime VEndDt)>(
            new CommandDefinition(lookupSql, new { comp = compCode }, cancellationToken: ct));

        if (range == default)
            throw new InvalidOperationException(
                $"No CPMTH parameter found in OM_COMP_PARAMETER for company '{compCode}'.");

        // IF TRUNC(:NEW.INVH_DT) BETWEEN VSTRDT AND VENDDT THEN RETURN; ELSE error.
        if (invDate < range.VStrDt.Date || invDate > range.VEndDt.Date)
            throw new InvalidOperationException("Sales date must be in the Current month");

        // IF :NEW.INVH_STATUS = 0 THEN error.
        if (status == 0)
            throw new InvalidOperationException("Cancelation Not Allowed");
    }
}
