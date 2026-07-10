# Login Form

> 30 nodes · cohesion 0.09

## Key Concepts

- [.Success()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.SharedKernel/Result.cs#L25) (7 connections)
- [.SaveChangesAsync()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Persistence/ERPDbContext.cs#L205) (6 connections)
- [IdentityService](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Persistence/Services/IdentityService.cs#L17) (5 connections)
- [Result](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.SharedKernel/Result.cs#L8) (5 connections)
- [.Create()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Domain/Entities/Company.cs#L49) (4 connections)
- [.Handle()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Branches/Commands/CreateBranch/CreateBranchCommand.cs#L31) (4 connections)
- [.Handle()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Companies/Commands/CreateCompany/CreateCompanyCommand.cs#L30) (4 connections)
- [.RegisterAsync()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Persistence/Services/IdentityService.cs#L36) (4 connections)
- **IRequestHandler** (4 connections)
- [CreateBranchCommandHandler](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Branches/Commands/CreateBranch/CreateBranchCommand.cs#L20) (3 connections)
- [CreateCompanyCommandHandler](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Companies/Commands/CreateCompany/CreateCompanyCommand.cs#L21) (3 connections)
- [GetBranchesQueryHandler](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Branches/Queries/GetBranches/GetBranchesQuery.cs#L15) (3 connections)
- [GetCompanyByIdQueryHandler](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Companies/Queries/GetCompanyById/GetCompanyByIdQuery.cs#L14) (3 connections)
- [.LoginAsync()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Persistence/Services/IdentityService.cs#L147) (3 connections)
- **AbstractValidator** (2 connections)
- [.AssignMenus()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AdminController.cs#L86) (2 connections)
- [.Login()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AuthController.cs#L27) (2 connections)
- [CreateBranchCommandValidator](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Branches/Commands/CreateBranch/CreateBranchCommand.cs#L55) (2 connections)
- [CreateCompanyCommandValidator](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Companies/Commands/CreateCompany/CreateCompanyCommand.cs#L48) (2 connections)
- [CreateBranchCommand.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Branches/Commands/CreateBranch/CreateBranchCommand.cs#L1) (2 connections)
- [CreateCompanyCommand.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Companies/Commands/CreateCompany/CreateCompanyCommand.cs#L1) (2 connections)
- [.Handle()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Companies/Queries/GetCompanyById/GetCompanyByIdQuery.cs#L23) (2 connections)
- [.RefreshTokenAsync()](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Persistence/Services/IdentityService.cs#L191) (2 connections)
- [GetBranchesQuery.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Branches/Queries/GetBranches/GetBranchesQuery.cs#L1) (1 connections)
- [GetCompanyByIdQuery.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Companies/Queries/GetCompanyById/GetCompanyByIdQuery.cs#L1) (1 connections)
- *... and 5 more nodes in this community*

## Class Diagram

```mermaid
classDiagram
    class CreateBranchCommandHandler {
        +CreateBranchCommand.cs()
        +.Handle()
    }
    class CreateBranchCommandValidator {
        +CreateBranchCommand.cs()
    }
    class CreateCompanyCommandHandler {
        +CreateCompanyCommand.cs()
        +.Handle()
    }
    class CreateCompanyCommandValidator {
        +CreateCompanyCommand.cs()
    }
    class GetBranchesQueryHandler {
        +GetBranchesQuery.cs()
        +.Handle()
    }
    class GetCompanyByIdQueryHandler {
        +GetCompanyByIdQuery.cs()
        +.Handle()
    }
    class IdentityService {
        +IdentityService.cs()
        +.RegisterAsync()
        +.LoginAsync()
        +.RefreshTokenAsync()
    }
    class Result {
        +Result.cs()
        +.Success()
        +.Failure()
    }
    Result <|-- Result
```

## Relationships

- No strong cross-community connections detected

## Source Files

- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.API\Controllers\AdminController.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AdminController.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.API\Controllers\AuthController.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.API/Controllers/AuthController.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.Application\Branches\Commands\CreateBranch\CreateBranchCommand.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Branches/Commands/CreateBranch/CreateBranchCommand.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.Application\Branches\Queries\GetBranches\GetBranchesQuery.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Branches/Queries/GetBranches/GetBranchesQuery.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.Application\Companies\Commands\CreateCompany\CreateCompanyCommand.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Companies/Commands/CreateCompany/CreateCompanyCommand.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.Application\Companies\Queries\GetCompanyById\GetCompanyByIdQuery.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Application/Companies/Queries/GetCompanyById/GetCompanyByIdQuery.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.Domain\Entities\Company.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Domain/Entities/Company.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.Persistence\ERPDbContext.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Persistence/ERPDbContext.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.Persistence\Services\IdentityService.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.Persistence/Services/IdentityService.cs)
- [D:\DESKTOP\TIDS_ERP_WEB\src\ERP.SharedKernel\Result.cs](file:///D:/DESKTOP/TIDS_ERP_WEB/src/ERP.SharedKernel/Result.cs)

## Audit Trail

- EXTRACTED: 54 (66%)
- INFERRED: 28 (34%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [[index]] to navigate.*