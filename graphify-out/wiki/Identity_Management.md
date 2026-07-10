# Identity Management

> 9 nodes · cohesion 0.22

## Key Concepts

- [AdminController](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AdminController.cs#L12) (9 connections)
- [AdminController.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AdminController.cs#L1) (2 connections)
- [.GetAllMenus()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AdminController.cs#L57) (1 connections)
- [.GetAssignedMenus()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AdminController.cs#L64) (1 connections)
- [.GetClients()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AdminController.cs#L24) (1 connections)
- [.GetCompanies()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AdminController.cs#L31) (1 connections)
- [.GetGroups()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AdminController.cs#L40) (1 connections)
- [.GetUsersByGroup()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AdminController.cs#L47) (1 connections)
- [AssignMenuRequest](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AdminController.cs#L122) (1 connections)

## Class Diagram

```mermaid
classDiagram
    class AdminController {
        +AdminController.cs()
        +.GetClients()
        +.GetCompanies()
        +.GetGroups()
        +.GetUsersByGroup()
        +.GetAllMenus()
        +.GetAssignedMenus()
        +.AssignMenus()
    }
    class AssignMenuRequest {
        +AdminController.cs()
    }
```

## Relationships

- No strong cross-community connections detected

## Source Files

- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.API\Controllers\AdminController.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AdminController.cs)

## Audit Trail

- EXTRACTED: 18 (100%)
- INFERRED: 0 (0%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [[index]] to navigate.*