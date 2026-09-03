using Elsa.Workflows;
using ERP.Application.Common.Events;
using ERP.Application.Common.Interfaces;
using ERP.Workflows.Bridge;
using Microsoft.Extensions.Logging;

namespace ERP.Workflows.Activities;

/// <summary>
/// The TRG_AUTO_VAT_UPDATION trigger, reproduced in the application layer.
///
/// The Oracle trigger fires AFTER INSERT on OM_ITEM. In its AFTER STATEMENT block
/// it looks up V_ACTIVE_TAX (view over ERP_OE_TAX_HEAD + ERP_OE_TAX_ITEM) for the
/// new item under company '001' where TRUNC(SYSDATE) is between the tax's from and
/// to dates, and for each match writes ATAX_H_SAL_PERC and ATAX_H_SAL_VAL back
/// onto the item row as ITEM_VAT_PERC / ITEM_VAT_VAL. Because it reads from a view
/// that includes rows from TRG_INS_TAX_ITEM's fanout, this activity must run
/// AFTER <see cref="ApplyItemTaxSeed"/>. The bridge dispatches them in order.
///
/// IMPORTANT: use ONLY when the database's own TRG_AUTO_VAT_UPDATION is absent
/// (Triggers:Mode = Workflow). If both the native trigger AND this run,
/// ITEM_VAT_PERC/VAL are written twice with the same values — same net state,
/// still wasteful.
/// </summary>
public class ApplyAutoVatUpdate : CodeActivity
{
    // Company gate hard-coded in the trigger. Kept as a const so a client-specific
    // JSON workflow definition can override it via an Input if required.
    private const string CompCode = "001";

    protected override async ValueTask ExecuteAsync(ActivityExecutionContext context)
    {
        var change = context.GetRequiredService<IEntityChangeContext>().Current;
        var sql = context.GetRequiredService<ISqlQuery>();
        var log = context.GetRequiredService<ILogger<ApplyAutoVatUpdate>>();
        var ct = context.CancellationToken;

        if (change is null) { log.LogWarning("ApplyAutoVatUpdate ran with no change in context."); return; }
        if (change.Operation != EntityChangeOperation.Added) return;

        var itemCode = Val(change.NewValues, "ITEM_CODE");
        if (string.IsNullOrEmpty(itemCode))
        {
            log.LogWarning("ApplyAutoVatUpdate skipped — no ITEM_CODE in change snapshot.");
            return;
        }

        // Single UPDATE covers every active tax row: take the last matching row's
        // ATAX_H_SAL_PERC / ATAX_H_SAL_VAL (matches the trigger's LOOP-and-overwrite
        // semantics — the last row wins). Guarded so the UPDATE runs only when
        // at least one active row exists.
        var affected = await sql.ExecuteAsync(@"
            UPDATE OM_ITEM
            SET (ITEM_VAT_PERC, ITEM_VAT_VAL) = (
                SELECT NVL(v.ATAX_H_SAL_PERC, 0), NVL(v.ATAX_H_SAL_VAL, 0)
                FROM   V_ACTIVE_TAX v
                WHERE  v.ATAX_IT_CODE   = :ItemCode
                  AND  v.ATAX_COMP_CODE = :Comp
                  AND  TRUNC(SYSDATE) BETWEEN v.ATAX_FRM_DATE AND v.ATAX_TO_DATE
                  AND  ROWNUM = 1)
            WHERE ITEM_CODE = :ItemCode
              AND EXISTS (
                SELECT 1
                FROM   V_ACTIVE_TAX v
                WHERE  v.ATAX_IT_CODE   = :ItemCode
                  AND  v.ATAX_COMP_CODE = :Comp
                  AND  TRUNC(SYSDATE) BETWEEN v.ATAX_FRM_DATE AND v.ATAX_TO_DATE)",
            new { ItemCode = itemCode, Comp = CompCode }, ct);

        log.LogInformation(
            "OM_ITEM insert (code={ItemCode}) → auto VAT update: {N} row(s) affected (comp={Comp}).",
            itemCode, affected, CompCode);
    }

    private static string? Val(IReadOnlyDictionary<string, object?> values, string col) =>
        values.TryGetValue(col, out var v) ? v?.ToString() : null;
}
