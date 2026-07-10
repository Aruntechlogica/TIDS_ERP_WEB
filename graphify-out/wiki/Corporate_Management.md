# Corporate Management

> 13 nodes · cohesion 0.21

## Key Concepts

- [.MapResult()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/ApiControllerBase.cs#L23) (6 connections)
- [ApiControllerBase](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/ApiControllerBase.cs#L11) (4 connections)
- [BranchController](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/BranchController.cs#L14) (4 connections)
- [CompanyController](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/CompanyController.cs#L14) (4 connections)
- **ApiControllerBase** (2 connections)
- [.MapFailure()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/ApiControllerBase.cs#L46) (2 connections)
- [.Create()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/BranchController.cs#L30) (2 connections)
- [.GetAll()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/BranchController.cs#L20) (2 connections)
- [.Create()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/CompanyController.cs#L30) (2 connections)
- [.GetById()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/CompanyController.cs#L20) (2 connections)
- [ApiControllerBase.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/ApiControllerBase.cs#L1) (1 connections)
- [BranchController.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/BranchController.cs#L1) (1 connections)
- [CompanyController.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/CompanyController.cs#L1) (1 connections)

## Class Diagram

```mermaid
classDiagram
    class ApiControllerBase {
        +ApiControllerBase.cs()
        +.MapResult()
        +.MapFailure()
    }
    class BranchController {
        +BranchController.cs()
        +.GetAll()
        +.Create()
    }
    class CompanyController {
        +CompanyController.cs()
        +.GetById()
        +.Create()
    }
```

## Relationships

- No strong cross-community connections detected

## Source Files

- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.API\Controllers\ApiControllerBase.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/ApiControllerBase.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.API\Controllers\BranchController.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/BranchController.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.API\Controllers\CompanyController.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/CompanyController.cs)

## Audit Trail

- EXTRACTED: 25 (76%)
- INFERRED: 8 (24%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [[index]] to navigate.*