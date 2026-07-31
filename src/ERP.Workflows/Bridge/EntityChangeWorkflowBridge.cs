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
        // Table → workflow map. Extend as more Oracle triggers are ported.
        var workflow = notification.Table.ToUpperInvariant() switch
        {
            "OM_CUSTOMER" => typeof(CustomerTriggerWorkflow),
            _ => null,
        };
        if (workflow is null) return;

        _context.Current = notification;
        try
        {
            if (workflow == typeof(CustomerTriggerWorkflow))
                await _runner.RunAsync<CustomerTriggerWorkflow>(cancellationToken: cancellationToken);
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
}
