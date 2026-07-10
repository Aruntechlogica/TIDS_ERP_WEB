# Community 2

> 17 nodes · cohesion 0.12

## Key Concepts

- [Branch](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Domain/Entities/Branch.cs#L9) (7 connections)
- [Company](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Domain/Entities/Company.cs#L10) (7 connections)
- [ApplicationUser](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Identity/ApplicationUser.cs#L11) (3 connections)
- **AuditableEntity** (2 connections)
- **IMultiTenant** (2 connections)
- [.Activate()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Domain/Entities/Branch.cs#L83) (1 connections)
- [.Create()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Domain/Entities/Branch.cs#L48) (1 connections)
- [.Deactivate()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Domain/Entities/Branch.cs#L84) (1 connections)
- [.Update()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Domain/Entities/Branch.cs#L69) (1 connections)
- [.Activate()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Domain/Entities/Company.cs#L87) (1 connections)
- [.AddBranch()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Domain/Entities/Company.cs#L90) (1 connections)
- [.Deactivate()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Domain/Entities/Company.cs#L88) (1 connections)
- [.Update()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Domain/Entities/Company.cs#L69) (1 connections)
- [Branch.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Domain/Entities/Branch.cs#L1) (1 connections)
- [Company.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Domain/Entities/Company.cs#L1) (1 connections)
- [ApplicationUser.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Identity/ApplicationUser.cs#L1) (1 connections)
- **IdentityUser** (1 connections)

## Class Diagram

```mermaid
classDiagram
    class ApplicationUser {
        +ApplicationUser.cs()
    }
    class Branch {
        +Branch.cs()
        +.Create()
        +.Update()
        +.Activate()
        +.Deactivate()
    }
    class Company {
        +Company.cs()
        +.Create()
        +.Update()
        +.Activate()
        +.Deactivate()
        +.AddBranch()
    }
```

## Relationships

- No strong cross-community connections detected

## Source Files

- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.Domain\Entities\Branch.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Domain/Entities/Branch.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.Domain\Entities\Company.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Domain/Entities/Company.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.Identity\ApplicationUser.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Identity/ApplicationUser.cs)

## Audit Trail

- EXTRACTED: 33 (100%)
- INFERRED: 0 (0%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [[index]] to navigate.*