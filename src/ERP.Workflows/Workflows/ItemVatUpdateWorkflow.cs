using Elsa.Workflows;
using ERP.Workflows.Activities;

namespace ERP.Workflows.Workflows;

/// <summary>
/// The TRG_AUTO_VAT_UPDATION "trigger" as a workflow. Dispatched by the entity-change
/// bridge whenever an OM_ITEM row is inserted (only when Triggers:Mode = Workflow),
/// AFTER <see cref="ItemTaxSeedWorkflow"/> — this workflow reads V_ACTIVE_TAX which
/// includes the rows the seed workflow just wrote, so ordering matters. The bridge
/// enforces that order.
/// </summary>
public class ItemVatUpdateWorkflow : WorkflowBase
{
    protected override void Build(IWorkflowBuilder builder) =>
        builder.Root = new ApplyAutoVatUpdate();
}
