using Elsa.Workflows;
using ERP.Application.Common.Events;
using ERP.Application.Common.Interfaces;
using ERP.Workflows.Bridge;
using Microsoft.Extensions.Logging;

namespace ERP.Workflows.Activities;

/// <summary>
/// The TRG_AUTO_ITEM_BARCODE trigger, reproduced in the application layer.
///
/// The Oracle trigger fires AFTER INSERT on OM_ITEM and writes one row to
/// OM_ITEM_UOM_BARCODE:
///     IUB_SYS_ID    = MAX(IUB_SYS_ID) + 1
///     IUB_ITEM_CODE = :NEW.ITEM_CODE
///     IUB_UOM_CODE  = :NEW.ITEM_UOM_CODE
///     IUB_BAR_CODE  = :NEW.ITEM_CODE               (item code doubles as its barcode)
///     IUB_CR_DT     = :NEW.ITEM_CR_DT
///     IUB_CR_UID    = :NEW.ITEM_CR_UID
///
/// This activity reproduces that INSERT via <see cref="ISqlQuery"/>, driven by
/// the row snapshot the bridge placed in <see cref="IEntityChangeContext"/>. The
/// MAX+1 pattern is preserved as-is to match the trigger; swap in
/// SEQ_OM_ITEM_UOM_BARCODE.NEXTVAL if the schema has a sequence and you want the
/// race-safe version.
///
/// IMPORTANT: use ONLY when the database's own TRG_AUTO_ITEM_BARCODE is absent
/// (Triggers:Mode = Workflow). If both the native trigger AND this run,
/// OM_ITEM_UOM_BARCODE gets two default rows per item (or one insert fails the
/// unique constraint if it has one).
/// </summary>
public class ApplyItemBarcodeSeed : CodeActivity
{
    protected override async ValueTask ExecuteAsync(ActivityExecutionContext context)
    {
        var change = context.GetRequiredService<IEntityChangeContext>().Current;
        var sql = context.GetRequiredService<ISqlQuery>();
        var log = context.GetRequiredService<ILogger<ApplyItemBarcodeSeed>>();
        var ct = context.CancellationToken;

        if (change is null) { log.LogWarning("ApplyItemBarcodeSeed ran with no change in context."); return; }
        if (change.Operation != EntityChangeOperation.Added) return;

        var itemCode = Val(change.NewValues, "ITEM_CODE");
        var uomCode = Val(change.NewValues, "ITEM_UOM_CODE");
        var crUid = Val(change.NewValues, "ITEM_CR_UID");
        if (string.IsNullOrEmpty(itemCode))
        {
            log.LogWarning("ApplyItemBarcodeSeed skipped — no ITEM_CODE in change snapshot.");
            return;
        }

        // Single INSERT ... SELECT gets the MAX+1 atomically in the same statement,
        // as opposed to the trigger's SELECT-then-INSERT which is even more race-prone.
        // Better than MAX+1 twice, still weaker than a sequence — swap to
        // SEQ_OM_ITEM_UOM_BARCODE.NEXTVAL later if the schema has one.
        var affected = await sql.ExecuteAsync(@"
            INSERT INTO OM_ITEM_UOM_BARCODE (
                IUB_SYS_ID, IUB_ITEM_CODE, IUB_UOM_CODE, IUB_BAR_CODE,
                IUB_CR_DT, IUB_CR_UID)
            SELECT NVL(MAX(IUB_SYS_ID), 0) + 1, :ItemCode, :UomCode, :ItemCode,
                   SYSDATE, :CrUid
            FROM   OM_ITEM_UOM_BARCODE",
            new { ItemCode = itemCode, UomCode = uomCode ?? "", CrUid = crUid ?? "AUTO" }, ct);

        log.LogInformation(
            "OM_ITEM insert (code={ItemCode}) → OM_ITEM_UOM_BARCODE seeded ({N} row).",
            itemCode, affected);
    }

    private static string? Val(IReadOnlyDictionary<string, object?> values, string col) =>
        values.TryGetValue(col, out var v) ? v?.ToString() : null;
}
