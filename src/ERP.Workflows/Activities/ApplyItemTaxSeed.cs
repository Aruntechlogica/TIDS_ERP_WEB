using Dapper;
using Elsa.Workflows;
using ERP.Application.Common.Events;
using ERP.Application.Common.Interfaces;
using ERP.Workflows.Bridge;
using Microsoft.Extensions.Logging;

namespace ERP.Workflows.Activities;

/// <summary>
/// The TRG_INS_TAX_ITEM trigger, reproduced in the application layer.
///
/// The Oracle trigger fires AFTER INSERT on OM_ITEM. For every company in
/// FM_COMPANY it fans out to ERP_OE_TAX_HEAD, picks the confirmed unfrozen tax
/// heads in the applicable group (VAT for regular items, PMS when the item's
/// group is 'UPR'), and inserts one ERP_OE_TAX_ITEM row per (tax, item, company)
/// with unit price 0 and freeze flag 'N'. This activity runs the same fanout via
/// <see cref="ISqlQuery"/>, driven by the row snapshot the bridge placed in
/// <see cref="IEntityChangeContext"/>.
///
/// IMPORTANT: use this ONLY when the database's own TRG_INS_TAX_ITEM is absent
/// (Triggers:Mode = Workflow). If both the native trigger AND this run,
/// ERP_OE_TAX_ITEM gets duplicate rows per (tax, item, company).
/// </summary>
public class ApplyItemTaxSeed : CodeActivity
{
    protected override async ValueTask ExecuteAsync(ActivityExecutionContext context)
    {
        var change = context.GetRequiredService<IEntityChangeContext>().Current;
        var sql = context.GetRequiredService<ISqlQuery>();
        var log = context.GetRequiredService<ILogger<ApplyItemTaxSeed>>();
        var ct = context.CancellationToken;

        if (change is null) { log.LogWarning("ApplyItemTaxSeed ran with no change in context."); return; }
        if (change.Operation != EntityChangeOperation.Added) return;

        var itemCode = Val(change.NewValues, "ITEM_CODE");
        var itemIg = Val(change.NewValues, "ITEM_IG_CODE");
        if (string.IsNullOrEmpty(itemCode))
        {
            log.LogWarning("ApplyItemTaxSeed skipped — no ITEM_CODE in change snapshot.");
            return;
        }

        // 'UPR' items use PMS taxes; everything else uses VAT — same branch the trigger has.
        var taxGroup = string.Equals(itemIg, "UPR", StringComparison.OrdinalIgnoreCase) ? "PMS" : "VAT";

        // One INSERT ... SELECT per company. Matches the trigger's nested FOR loops but
        // in a single SQL round trip — SEQ_ERP_OE_TAX_ITEM.NEXTVAL is atomic per row.
        // Companies are read from FM_COMPANY like the trigger does.
        var comps = await sql.QueryAsync<string>("SELECT COMP_CODE FROM FM_COMPANY", null, ct);
        int inserted = 0;
        foreach (var comp in comps)
        {
            var n = await sql.ExecuteAsync(@"
                INSERT INTO ERP_OE_TAX_ITEM (
                    TAXIT_SYS_ID, TAXIT_TAX_SYS_ID, TAXIT_ITEM_CODE, TAXIT_ITEM_UNIT_SEL_PRICE,
                    TAXIT_CR_UID, TAXIT_CR_DT, TAXIT_FRZ_FLAG, TAXIT_ITEM_GRP_CODE)
                SELECT SEQ_ERP_OE_TAX_ITEM.NEXTVAL, h.TAX_SYS_ID, :ItemCode, 0,
                       'AUTO', SYSDATE, 'N', :ItemIg
                FROM   ERP_OE_TAX_HEAD h
                WHERE  h.TAX_COMP_CODE = :Comp
                  AND  h.TAX_GROUP     = :Grp
                  AND  h.TAX_CNF_YN    = 'Y'
                  AND  h.TAX_FRZ_YN    = 'N'",
                new { Comp = comp, Grp = taxGroup, ItemCode = itemCode, ItemIg = itemIg ?? "" }, ct);
            inserted += n;
        }

        log.LogInformation(
            "OM_ITEM insert (code={ItemCode}, ig={ItemIg}) → {N} ERP_OE_TAX_ITEM rows across {C} companies (group={Grp}).",
            itemCode, itemIg, inserted, comps.Count, taxGroup);
    }

    private static string? Val(IReadOnlyDictionary<string, object?> values, string col) =>
        values.TryGetValue(col, out var v) ? v?.ToString() : null;
}
