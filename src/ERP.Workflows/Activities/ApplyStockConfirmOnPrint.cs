using Dapper;
using Elsa.Workflows;
using ERP.Application.Common.Events;
using ERP.Application.Common.Interfaces;
using ERP.Workflows.Bridge;
using Microsoft.Extensions.Logging;

namespace ERP.Workflows.Activities;

/// <summary>
/// The TRG_STK_CONFIRM_PRINT trigger, reproduced in the application layer.
///
/// The Oracle trigger fires AFTER UPDATE OF INVH_PRINT_STATUS on OT_INVOICE_HEAD
/// when all of these hold on the changed row:
///     INVH_COMP_CODE   = '002'
///     INVH_PRINT_STATUS = 1
///     INVH_CR_UID      &lt;&gt; 'ADMIN' AND IS NOT NULL
///     INVH_STATUS       IS NULL
///     INVH_TXN_CODE     NOT IN ('VSI','TSI','V01','V02','V03')
/// Body:
///     SELECT TXN_TYPE FROM OM_TXN WHERE TXN_CODE = :NEW.INVH_TXN_CODE;
///     DELETE FROM ADM_UPDATE WHERE TXN_TYPE = &lt;t&gt; AND TN_SYS_ID = :NEW.INVH_SYS_ID;
///     Proc_Stk_Confirmation(&lt;t&gt;, :NEW.INVH_SYS_ID, OUT ret);
///
/// This activity runs the same steps via <see cref="ISqlQuery"/> (the app's shared
/// DB connection), driven by the row snapshot the bridge placed in
/// <see cref="IEntityChangeContext"/>. The bridge is expected to have already
/// evaluated the WHEN clause, but the activity re-checks defensively — a workflow
/// can also be dispatched from Elsa Studio, without the bridge in the loop.
///
/// IMPORTANT: use ONLY when the database's own TRG_STK_CONFIRM_PRINT is absent
/// (Triggers:Mode = Workflow). If both the native trigger AND this run,
/// Proc_Stk_Confirmation is called twice per print — the second call is expected
/// to no-op on the ADM_UPDATE row it already deleted, but do not rely on that.
/// </summary>
public class ApplyStockConfirmOnPrint : CodeActivity
{
    // Txn codes the trigger's WHEN clause explicitly skips.
    private static readonly HashSet<string> SkipTxnCodes =
        new(StringComparer.OrdinalIgnoreCase) { "VSI", "TSI", "V01", "V02", "V03" };

    // Only company '002' — matches the hardcoded value in the Oracle WHEN clause.
    private const string TargetCompCode = "002";

    protected override async ValueTask ExecuteAsync(ActivityExecutionContext context)
    {
        var change = context.GetRequiredService<IEntityChangeContext>().Current;
        var sql = context.GetRequiredService<ISqlQuery>();
        var log = context.GetRequiredService<ILogger<ApplyStockConfirmOnPrint>>();
        var ct = context.CancellationToken;

        if (change is null)
        {
            log.LogWarning("ApplyStockConfirmOnPrint ran with no change in context.");
            return;
        }
        if (change.Operation != EntityChangeOperation.Modified) return;

        // Re-check the WHEN clause — cheap, and lets this activity be safely invoked
        // from Elsa Studio directly without going through the bridge.
        var compCode = Val<string>(change.NewValues, "INVH_COMP_CODE");
        var printStatus = ToInt(Val<object?>(change.NewValues, "INVH_PRINT_STATUS"));
        var crUid = Val<string>(change.NewValues, "INVH_CR_UID");
        var status = Val<object?>(change.NewValues, "INVH_STATUS");
        var txnCode = Val<string>(change.NewValues, "INVH_TXN_CODE");
        var sysId = ToLong(Val<object?>(change.NewValues, "INVH_SYS_ID"));

        // Only run when INVH_PRINT_STATUS just transitioned to 1 — mirrors the
        // UPDATE OF trigger targeting that column. If the old value already was 1
        // this is a no-op (the trigger would still fire, but the DELETE + proc are
        // idempotent enough that skipping the re-fire is the safer choice).
        var oldPrintStatus = ToInt(Val<object?>(change.OldValues, "INVH_PRINT_STATUS"));
        if (oldPrintStatus == 1) return;

        var whenClause =
            string.Equals(compCode, TargetCompCode, StringComparison.Ordinal) &&
            printStatus == 1 &&
            !string.IsNullOrEmpty(crUid) &&
            !string.Equals(crUid, "ADMIN", StringComparison.OrdinalIgnoreCase) &&
            status is null &&
            !string.IsNullOrEmpty(txnCode) &&
            !SkipTxnCodes.Contains(txnCode!) &&
            sysId > 0;

        if (!whenClause) return;

        // Body of the AFTER STATEMENT block.
        var txnType = await sql.QueryFirstOrDefaultAsync<string>(
            "SELECT TXN_TYPE FROM OM_TXN WHERE TXN_CODE = :TxnCode",
            new { TxnCode = txnCode }, ct);

        if (string.IsNullOrWhiteSpace(txnType))
        {
            // Cursor C1%FOUND would be false — the trigger silently skips the rest.
            log.LogInformation(
                "OT_INVOICE_HEAD print (sysId={SysId}, txn={Txn}): no OM_TXN row; nothing to confirm.",
                sysId, txnCode);
            return;
        }

        await sql.ExecuteAsync(
            "DELETE FROM ADM_UPDATE WHERE TXN_TYPE = :TxnType AND TN_SYS_ID = :SysId",
            new { TxnType = txnType, SysId = sysId }, ct);

        // Proc_Stk_Confirmation(txnType, sysId, OUT ret) — the legacy stock
        // confirmation procedure. Uses DynamicParameters so the OUT param is bindable.
        var p = new DynamicParameters();
        p.Add("P_TXN_TYPE", txnType);
        p.Add("P_SYS_ID", sysId);
        p.Add("P_RET_VAL", null, System.Data.DbType.String, System.Data.ParameterDirection.Output, size: 5);
        await sql.ExecuteAsync(
            "BEGIN Proc_Stk_Confirmation(:P_TXN_TYPE, :P_SYS_ID, :P_RET_VAL); END;", p, ct);

        var ret = p.Get<string?>("P_RET_VAL");
        log.LogInformation(
            "OT_INVOICE_HEAD print → stock confirmed (sysId={SysId}, txnType={TxnType}, ret={Ret}).",
            sysId, txnType, ret);
    }

    private static T? Val<T>(IReadOnlyDictionary<string, object?> values, string col)
    {
        if (!values.TryGetValue(col, out var v) || v is null) return default;
        if (v is T t) return t;
        try { return (T)Convert.ChangeType(v, typeof(T))!; }
        catch { return default; }
    }

    private static int? ToInt(object? v) =>
        v is null ? null : (int?)Convert.ToInt32(v);

    private static long ToLong(object? v) =>
        v is null ? 0 : Convert.ToInt64(v);
}
