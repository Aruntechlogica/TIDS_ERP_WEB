using Elsa.Workflows;
using Elsa.Workflows.Activities;

namespace ERP.Workflows.Workflows;

/// <summary>
/// Phase-1 smoke test: proves the Elsa engine is registered and can execute a
/// code-defined workflow end to end. Replaced/joined by real trigger-equivalent
/// workflows (e.g. "write history row on update") in later phases.
/// </summary>
public class HelloTriggerWorkflow : WorkflowBase
{
    protected override void Build(IWorkflowBuilder builder) =>
        builder.Root = new WriteLine("ERP trigger-workflow engine is alive.");
}
