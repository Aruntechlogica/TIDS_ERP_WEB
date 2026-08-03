using ERP.Application.Common.Events;

namespace ERP.Workflows.Bridge;

/// <summary>
/// Carries the row change from the MediatR bridge into the running workflow's
/// activities. Scoped, so the value set just before a workflow runs is the value
/// its activities read (the workflow executes in-process, in the same DI scope).
/// </summary>
public interface IEntityChangeContext
{
    EntityChangedNotification? Current { get; set; }
}

public sealed class EntityChangeContext : IEntityChangeContext
{
    public EntityChangedNotification? Current { get; set; }
}
