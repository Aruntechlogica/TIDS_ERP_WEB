using Elsa.Workflows;
using ERP.Workflows.Activities;

namespace ERP.Workflows.Workflows;

/// <summary>
/// The TRG_AUTO_ITEM_BARCODE "trigger" as a workflow. Dispatched by the
/// entity-change bridge whenever an OM_ITEM row is inserted (only when
/// Triggers:Mode = Workflow). Its single activity seeds one OM_ITEM_UOM_BARCODE
/// row where IUB_BAR_CODE = ITEM_CODE. Independent of the other OM_ITEM insert
/// workflows — order does not matter — but the bridge runs it after the tax
/// workflows for consistency with the DB trigger enumeration order.
/// </summary>
public class ItemBarcodeSeedWorkflow : WorkflowBase
{
    protected override void Build(IWorkflowBuilder builder) =>
        builder.Root = new ApplyItemBarcodeSeed();
}
