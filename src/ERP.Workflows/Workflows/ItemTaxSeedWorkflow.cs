using Elsa.Workflows;
using ERP.Workflows.Activities;

namespace ERP.Workflows.Workflows;

/// <summary>
/// The TRG_INS_TAX_ITEM "trigger" as a workflow. Dispatched by the entity-change
/// bridge whenever an OM_ITEM row is inserted (only when Triggers:Mode = Workflow).
/// Its single activity fans out to ERP_OE_TAX_HEAD per company and inserts one
/// ERP_OE_TAX_ITEM row per applicable (tax, item, company).
///
/// Being a workflow, its definition can be versioned and vary per client — the
/// hardcoded VAT / PMS branch and the FM_COMPANY loop live in the activity for
/// this base version, but a client-specific import (see the JSON under
/// Workflows/Definitions/) can replace the root with its own branch structure.
/// </summary>
public class ItemTaxSeedWorkflow : WorkflowBase
{
    protected override void Build(IWorkflowBuilder builder) =>
        builder.Root = new ApplyItemTaxSeed();
}
