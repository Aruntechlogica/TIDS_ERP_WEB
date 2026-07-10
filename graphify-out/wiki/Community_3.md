# Community 3

> 15 nodes · cohesion 0.14

## Key Concepts

- [AuthService](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Infrastructure/Services/AuthService.cs#L15) (5 connections)
- [AuthController](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AuthController.cs#L10) (4 connections)
- **ControllerBase** (4 connections)
- [AuthController.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AuthController.cs#L1) (3 connections)
- [MenuController](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/MenuController.cs#L11) (3 connections)
- [.GeneratePassword()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AuthController.cs#L47) (2 connections)
- [.GenerateJwtToken()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Infrastructure/Services/AuthService.cs#L70) (2 connections)
- [.GeneratePasswordHash()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Infrastructure/Services/AuthService.cs#L64) (2 connections)
- [.LoginAsync()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Infrastructure/Services/AuthService.cs#L26) (2 connections)
- [AdmLoginRequest](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AuthController.cs#L21) (1 connections)
- [GeneratePasswordRequest](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AuthController.cs#L42) (1 connections)
- [MenuController.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/MenuController.cs#L1) (1 connections)
- [AuthService.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Infrastructure/Services/AuthService.cs#L1) (1 connections)
- **IAuthService** (1 connections)
- [.GetMyMenus()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/MenuController.cs#L23) (1 connections)

## Class Diagram

```mermaid
classDiagram
    class AdmLoginRequest {
        +AuthController.cs()
    }
    class AuthController {
        +AuthController.cs()
        +.Login()
        +.GeneratePassword()
    }
    class GeneratePasswordRequest {
        +AuthController.cs()
    }
    class AuthService {
        +AuthService.cs()
        +.LoginAsync()
        +.GeneratePasswordHash()
        +.GenerateJwtToken()
    }
    class MenuController {
        +MenuController.cs()
        +.GetMyMenus()
    }
```

## Relationships

- No strong cross-community connections detected

## Source Files

- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.API\Controllers\AuthController.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AuthController.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.API\Controllers\MenuController.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/MenuController.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.Infrastructure\Services\AuthService.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Infrastructure/Services/AuthService.cs)

## Audit Trail

- EXTRACTED: 31 (94%)
- INFERRED: 2 (6%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [[index]] to navigate.*