using Elsa.Workflows;
using ERP.Application.Common.Events;
using ERP.Workflows.Workflows;
using MediatR;
using Microsoft.Extensions.Logging;

namespace ERP.Workflows.Bridge;

/// <summary>
/// The bridge from a row change to an Elsa workflow — the app-side replacement for
/// a database trigger. Maps a changed table to the workflow that reproduces its
/// trigger's logic and runs it, passing the change through <see cref="IEntityChangeContext"/>.
///
/// Runs only when the notification is published, which itself only happens when
/// Triggers:Mode = Workflow — so on Oracle (native triggers) this never fires.
/// Add one <c>case</c> per ported trigger.
/// </summary>
public sealed class EntityChangeWorkflowBridge : INotificationHandler<EntityChangedNotification>
{
    private readonly IWorkflowRunner _runner;
    private readonly IEntityChangeContext _context;
    private readonly ILogger<EntityChangeWorkflowBridge> _log;

    public EntityChangeWorkflowBridge(
        IWorkflowRunner runner, IEntityChangeContext context, ILogger<EntityChangeWorkflowBridge> log)
    {
        _runner = runner;
        _context = context;
        _log = log;
    }

    public async Task Handle(EntityChangedNotification notification, CancellationToken cancellationToken)
    {
        // Table → ordered list of workflows. A single row change can trigger several
        // Oracle triggers (e.g. an OM_ITEM insert fires both TRG_INS_TAX_ITEM and
        // TRG_AUTO_VAT_UPDATION); replay them in order here. Firing a workflow for
        // every modification is fine — its activity re-checks the WHEN clause and
        // no-ops when it does not match.
        var workflows = WorkflowsFor(notification);
        if (workflows.Count == 0) return;

        _context.Current = notification;
        try
        {
            foreach (var wf in workflows)
            {
                if (wf == typeof(CustomerTriggerWorkflow))
                    await _runner.RunAsync<CustomerTriggerWorkflow>(cancellationToken: cancellationToken);
                else if (wf == typeof(StockConfirmOnPrintWorkflow))
                    await _runner.RunAsync<StockConfirmOnPrintWorkflow>(cancellationToken: cancellationToken);
                else if (wf == typeof(ItemTaxSeedWorkflow))
                    await _runner.RunAsync<ItemTaxSeedWorkflow>(cancellationToken: cancellationToken);
                else if (wf == typeof(ItemVatUpdateWorkflow))
                    await _runner.RunAsync<ItemVatUpdateWorkflow>(cancellationToken: cancellationToken);
                else if (wf == typeof(ItemBarcodeSeedWorkflow))
                    await _runner.RunAsync<ItemBarcodeSeedWorkflow>(cancellationToken: cancellationToken);
            }
        }
        catch (System.Exception ex)
        {
            // A workflow failure must not roll back the row that already saved. Log and move on.
            _log.LogError(ex, "Trigger workflow for {Table} ({Op}) failed.", notification.Table, notification.Operation);
        }
        finally
        {
            _context.Current = null;
        }
    }

    private static List<Type> WorkflowsFor(EntityChangedNotification n)
    {
        var list = new List<Type>();
        switch (n.Table.ToUpperInvariant())
        {
            case "OM_CUSTOMER":
                list.Add(typeof(CustomerTriggerWorkflow));
                break;
            case "OT_INVOICE_HEAD" when n.Operation == EntityChangeOperation.Modified:
                list.Add(typeof(StockConfirmOnPrintWorkflow));
                break;
            // OM_ITEM insert fires three triggers on the DB; replay in a valid order.
            // TRG_INS_TAX_ITEM (seed) must come before TRG_AUTO_VAT_UPDATION because
            // the VAT update reads V_ACTIVE_TAX which is populated by the seed rows.
            // TRG_AUTO_ITEM_BARCODE is independent (writes to a different table) —
            // place it last for a deterministic run order.
            case "OM_ITEM" when n.Operation == EntityChangeOperation.Added:
                list.Add(typeof(ItemTaxSeedWorkflow));
                list.Add(typeof(ItemVatUpdateWorkflow));
                list.Add(typeof(ItemBarcodeSeedWorkflow));
                break;
        }
        return list;
    }
}
