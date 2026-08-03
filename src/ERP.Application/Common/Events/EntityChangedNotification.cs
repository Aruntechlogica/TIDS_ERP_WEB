using MediatR;

namespace ERP.Application.Common.Events;

/// <summary>What happened to a row — the app-side equivalent of a trigger's event.</summary>
public enum EntityChangeOperation { Added, Modified, Deleted }

/// <summary>
/// Raised after a row is written, so the application can run the logic a database
/// trigger would have run. This lets the ERP behave the same on a database that
/// has no triggers (e.g. Cassandra). It is only published when
/// <c>Triggers:Mode = Workflow</c>; on a database that already has native triggers
/// (Oracle) the mode is <c>Database</c> and nothing is raised.
///
/// Values are snapshots taken at save time. For an insert <see cref="OldValues"/>
/// is empty; for a delete <see cref="NewValues"/> is empty.
/// </summary>
public sealed record EntityChangedNotification(
    string Table,
    string ClrType,
    EntityChangeOperation Operation,
    IReadOnlyDictionary<string, object?> Keys,
    IReadOnlyDictionary<string, object?> OldValues,
    IReadOnlyDictionary<string, object?> NewValues) : INotification;
