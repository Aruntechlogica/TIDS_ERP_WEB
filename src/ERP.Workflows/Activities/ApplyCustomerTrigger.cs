using Dapper;
using Elsa.Workflows;
using ERP.Application.Common.Events;
using ERP.Application.Common.Interfaces;
using ERP.Workflows.Bridge;
using Microsoft.Extensions.Logging;

namespace ERP.Workflows.Activities;

/// <summary>
/// The OM_CUSTOMER_TRG01 trigger, reproduced in the application layer.
///
/// The Oracle trigger keeps FM_CUSTOMER in sync with OM_CUSTOMER:
///   INSERT → insert 5 columns into FM_CUSTOMER
///   UPDATE → update the customer's FM_CUSTOMER row
///   DELETE → delete the FM_CUSTOMER row
/// This activity runs the same INSERT/UPDATE/DELETE via <see cref="ISqlQuery"/>
/// (the app's shared DB connection), driven by the row snapshot the bridge placed
/// in <see cref="IEntityChangeContext"/>.
///
/// IMPORTANT: use this ONLY when the database's own OM_CUSTOMER_TRG01 is absent
/// (Triggers:Mode = Workflow). If both the native trigger AND this run, FM_CUSTOMER
/// is written twice.
/// </summary>
public class ApplyCustomerTrigger : CodeActivity
{
    // FM_CUSTOMER columns written on insert (matches the trigger's INSERT list).
    private static readonly string[] InsertCols =
        { "CUST_CODE", "CUST_NAME", "CUST_SHORT_NAME", "CUST_MAIN_ACNT_CODE", "CUST_VAT_NO" };

    // Columns the trigger's UPDATE sets (CUST_CODE is the key, used in WHERE).
    private static readonly string[] UpdateCols =
    {
        "CUST_NAME", "CUST_SHORT_NAME", "CUST_LONG_NAME", "CUST_MAIN_ACNT_CODE",
        "CUST_INV_ADD_1", "CUST_INV_ADD_2", "CUST_INV_ADD_3",
        "CUST_DEL_ADD_1", "CUST_DEL_ADD_2", "CUST_DEL_ADD_3",
        "CUST_CONTACT", "CUST_PHONE", "CUST_TELEX_FAX",
        "CUST_COU_CODE", "CUST_CIT_CODE", "CUST_ARE_CODE", "CUST_CG_CODE",
        "CUST_CREDIT_CONTROL_YN", "CUST_REGULAR_YN", "CUST_FRZ_FLAG",
        "CUST_CR_UID", "CUST_CR_DT", "CUST_UPD_UID", "CUST_UPD_DT",
        "CUST_CHECK_REQ_YN", "CUST_TRADE_LICENSE_EXP_DT", "CUST_VAT_NO",
    };

    protected override async ValueTask ExecuteAsync(ActivityExecutionContext context)
    {
        var change = context.GetRequiredService<IEntityChangeContext>().Current;
        var sql = context.GetRequiredService<ISqlQuery>();
        var log = context.GetRequiredService<ILogger<ApplyCustomerTrigger>>();
        var ct = context.CancellationToken;

        if (change is null) { log.LogWarning("ApplyCustomerTrigger ran with no change in context."); return; }

        switch (change.Operation)
        {
            case EntityChangeOperation.Added:
            {
                var cols = string.Join(", ", InsertCols);
                var binds = string.Join(", ", InsertCols.Select(c => ":" + c));
                await sql.ExecuteAsync(
                    $"INSERT INTO FM_CUSTOMER ({cols}) VALUES ({binds})",
                    Params(change.NewValues, InsertCols), ct);
                break;
            }

            case EntityChangeOperation.Modified:
            {
                var sets = string.Join(", ", UpdateCols.Select(c => $"{c} = :{c}"));
                var p = Params(change.NewValues, UpdateCols);
                p.Add("CUST_CODE", Val(change.NewValues, "CUST_CODE"));
                await sql.ExecuteAsync(
                    $"UPDATE FM_CUSTOMER SET {sets} WHERE CUST_CODE = :CUST_CODE", p, ct);
                break;
            }

            case EntityChangeOperation.Deleted:
            {
                var p = new DynamicParameters();
                p.Add("CUST_CODE", Val(change.OldValues, "CUST_CODE"));
                await sql.ExecuteAsync("DELETE FROM FM_CUSTOMER WHERE CUST_CODE = :CUST_CODE", p, ct);
                break;
            }
        }

        log.LogInformation("OM_CUSTOMER {Op} mirrored to FM_CUSTOMER (CUST_CODE={Code}).",
            change.Operation, Val(change.NewValues.Count > 0 ? change.NewValues : change.OldValues, "CUST_CODE"));
    }

    private static DynamicParameters Params(IReadOnlyDictionary<string, object?> values, IEnumerable<string> cols)
    {
        var p = new DynamicParameters();
        foreach (var c in cols) p.Add(c, Val(values, c));
        return p;
    }

    private static object? Val(IReadOnlyDictionary<string, object?> values, string col) =>
        values.TryGetValue(col, out var v) ? v : null;
}
