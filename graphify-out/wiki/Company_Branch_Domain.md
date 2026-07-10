# Company Branch Domain

> 14 nodes · cohesion 0.14

## Key Concepts

- [ERPDbContext](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Persistence/ERPDbContext.cs#L20) (6 connections)
- [AggregateRoot](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.SharedKernel/AggregateRoot.cs#L8) (4 connections)
- [.DispatchDomainEventsAsync()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Persistence/ERPDbContext.cs#L270) (3 connections)
- [.ClearDomainEvents()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.SharedKernel/AggregateRoot.cs#L23) (2 connections)
- [AuditableEntity](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.SharedKernel/AuditableEntity.cs#L17) (2 connections)
- [AuditableEntity.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.SharedKernel/AuditableEntity.cs#L1) (2 connections)
- **Entity** (2 connections)
- [.RaiseDomainEvent()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.SharedKernel/AggregateRoot.cs#L18) (1 connections)
- [IMultiTenant](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.SharedKernel/AuditableEntity.cs#L8) (1 connections)
- [ERPDbContext.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Persistence/ERPDbContext.cs#L1) (1 connections)
- [AggregateRoot.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.SharedKernel/AggregateRoot.cs#L1) (1 connections)
- [.OnModelCreating()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Persistence/ERPDbContext.cs#L46) (1 connections)
- **IApplicationDbContext** (1 connections)
- **IdentityDbContext** (1 connections)

## Class Diagram

```mermaid
classDiagram
    class AggregateRoot {
        +AggregateRoot.cs()
        +.RaiseDomainEvent()
        +.ClearDomainEvents()
    }
    class AuditableEntity {
        +AuditableEntity.cs()
    }
    class IMultiTenant {
        +AuditableEntity.cs()
    }
    class ERPDbContext {
        +ERPDbContext.cs()
        +.OnModelCreating()
        +.SaveChangesAsync()
        +.DispatchDomainEventsAsync()
    }
```

## Relationships

- No strong cross-community connections detected

## Source Files

- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.Persistence\ERPDbContext.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Persistence/ERPDbContext.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.SharedKernel\AggregateRoot.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.SharedKernel/AggregateRoot.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.SharedKernel\AuditableEntity.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.SharedKernel/AuditableEntity.cs)

## Audit Trail

- EXTRACTED: 26 (93%)
- INFERRED: 2 (7%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [[index]] to navigate.*