using Elsa.Workflows;
using ERP.Workflows.Activities;

namespace ERP.Workflows.Workflows;

/// <summary>
/// The OM_CUSTOMER "trigger" as a workflow. Dispatched by the entity-change bridge
/// whenever an OM_CUSTOMER row is inserted/updated/deleted (only when
/// Triggers:Mode = Workflow). Its single activity applies the trigger's logic.
///
/// Being a workflow, its definition can be versioned and vary per client — the
/// reason a workflow engine is used rather than a hard-coded SaveChanges hook.
/// </summary>
public class CustomerTriggerWorkflow : WorkflowBase
{
    protected override void Build(IWorkflowBuilder builder) =>
        builder.Root = new ApplyCustomerTrigger();
}
