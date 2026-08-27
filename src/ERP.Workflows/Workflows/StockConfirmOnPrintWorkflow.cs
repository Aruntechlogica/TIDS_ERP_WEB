using Elsa.Workflows;
using ERP.Workflows.Activities;

namespace ERP.Workflows.Workflows;

/// <summary>
/// The TRG_STK_CONFIRM_PRINT "trigger" as a workflow. Dispatched by the entity-change
/// bridge whenever an OT_INVOICE_HEAD row's INVH_PRINT_STATUS is updated (only when
/// Triggers:Mode = Workflow). Its single activity applies the trigger's logic —
/// look up TXN_TYPE, clear the ADM_UPDATE row, and call Proc_Stk_Confirmation.
///
/// Being a workflow, its definition can be versioned and vary per client. The
/// hardcoded company '002' and the excluded txn-code list live in the activity for
/// this base version — a client-specific import (see the JSON under Workflows/)
/// can replace this root with its own gate + branch structure without touching code.
/// </summary>
public class StockConfirmOnPrintWorkflow : WorkflowBase
{
    protected override void Build(IWorkflowBuilder builder) =>
        builder.Root = new ApplyStockConfirmOnPrint();
}
