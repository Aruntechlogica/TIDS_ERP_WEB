using System;

namespace ERP.SharedKernel;

/// <summary>
/// Interface representing a domain event.
/// </summary>
public interface IDomainEvent
{
    DateTime OccurredOn { get; }
}

/// <summary>
/// Base record for all domain events.
/// </summary>
public abstract record DomainEvent(DateTime OccurredOn) : IDomainEvent
{
    protected DomainEvent() : this(DateTime.UtcNow) { }
}
