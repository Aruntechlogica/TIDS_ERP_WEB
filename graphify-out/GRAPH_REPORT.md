# Graph Report - D:\DESKTOP\TIDS_ERP_WEB  (2026-07-07)

## Corpus Check
- 88 files · ~126,554 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 239 nodes · 194 edges · 70 communities detected
- Extraction: 90% EXTRACTED · 10% INFERRED · 0% AMBIGUOUS · INFERRED: 20 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_Community 0|Community 0]]
- [[_COMMUNITY_Community 1|Community 1]]
- [[_COMMUNITY_Community 2|Community 2]]
- [[_COMMUNITY_Community 3|Community 3]]
- [[_COMMUNITY_Community 4|Community 4]]
- [[_COMMUNITY_Community 5|Community 5]]
- [[_COMMUNITY_Community 6|Community 6]]
- [[_COMMUNITY_Community 7|Community 7]]
- [[_COMMUNITY_Community 8|Community 8]]
- [[_COMMUNITY_Community 9|Community 9]]
- [[_COMMUNITY_Community 10|Community 10]]
- [[_COMMUNITY_Community 11|Community 11]]
- [[_COMMUNITY_Community 12|Community 12]]
- [[_COMMUNITY_Community 13|Community 13]]
- [[_COMMUNITY_Community 14|Community 14]]
- [[_COMMUNITY_Community 15|Community 15]]
- [[_COMMUNITY_Community 16|Community 16]]
- [[_COMMUNITY_Community 17|Community 17]]
- [[_COMMUNITY_Community 18|Community 18]]
- [[_COMMUNITY_Community 19|Community 19]]
- [[_COMMUNITY_Community 20|Community 20]]
- [[_COMMUNITY_Community 21|Community 21]]
- [[_COMMUNITY_Community 22|Community 22]]
- [[_COMMUNITY_Community 23|Community 23]]
- [[_COMMUNITY_Community 24|Community 24]]
- [[_COMMUNITY_Community 25|Community 25]]
- [[_COMMUNITY_Community 26|Community 26]]
- [[_COMMUNITY_Community 27|Community 27]]
- [[_COMMUNITY_Community 28|Community 28]]
- [[_COMMUNITY_Community 29|Community 29]]
- [[_COMMUNITY_Community 30|Community 30]]
- [[_COMMUNITY_Community 31|Community 31]]
- [[_COMMUNITY_Community 32|Community 32]]
- [[_COMMUNITY_Community 33|Community 33]]
- [[_COMMUNITY_Community 34|Community 34]]
- [[_COMMUNITY_Community 35|Community 35]]
- [[_COMMUNITY_Community 36|Community 36]]
- [[_COMMUNITY_Community 37|Community 37]]
- [[_COMMUNITY_Community 38|Community 38]]
- [[_COMMUNITY_Community 39|Community 39]]
- [[_COMMUNITY_Community 40|Community 40]]
- [[_COMMUNITY_Community 41|Community 41]]
- [[_COMMUNITY_Community 42|Community 42]]
- [[_COMMUNITY_Community 43|Community 43]]
- [[_COMMUNITY_Community 44|Community 44]]
- [[_COMMUNITY_Community 45|Community 45]]
- [[_COMMUNITY_Community 46|Community 46]]
- [[_COMMUNITY_Community 47|Community 47]]
- [[_COMMUNITY_Community 48|Community 48]]
- [[_COMMUNITY_Community 49|Community 49]]
- [[_COMMUNITY_Community 50|Community 50]]
- [[_COMMUNITY_Community 51|Community 51]]
- [[_COMMUNITY_Community 52|Community 52]]
- [[_COMMUNITY_Community 53|Community 53]]
- [[_COMMUNITY_Community 54|Community 54]]
- [[_COMMUNITY_Community 55|Community 55]]
- [[_COMMUNITY_Community 56|Community 56]]
- [[_COMMUNITY_Community 57|Community 57]]
- [[_COMMUNITY_Community 58|Community 58]]
- [[_COMMUNITY_Community 59|Community 59]]
- [[_COMMUNITY_Community 60|Community 60]]
- [[_COMMUNITY_Community 61|Community 61]]
- [[_COMMUNITY_Community 62|Community 62]]
- [[_COMMUNITY_Community 63|Community 63]]
- [[_COMMUNITY_Community 64|Community 64]]
- [[_COMMUNITY_Community 65|Community 65]]
- [[_COMMUNITY_Community 66|Community 66]]
- [[_COMMUNITY_Community 67|Community 67]]
- [[_COMMUNITY_Community 68|Community 68]]
- [[_COMMUNITY_Community 69|Community 69]]

## God Nodes (most connected - your core abstractions)
1. `DependencyInjection` - 10 edges
2. `AdminController` - 9 edges
3. `Branch` - 7 edges
4. `Company` - 7 edges
5. `ERPDbContext` - 6 edges
6. `AuthService` - 5 edges
7. `IdentityService` - 5 edges
8. `Result` - 5 edges
9. `ApiControllerBase` - 4 edges
10. `AuthController` - 4 edges

## Surprising Connections (you probably didn't know these)
- `AdminController` --inherits--> `ControllerBase`  [EXTRACTED]
  D:\DESKTOP\TIDS_ERP_WEB\src\ERP.API\Controllers\AdminController.cs →   _Bridges community 7 → community 3_
- `ApiControllerBase` --inherits--> `ControllerBase`  [EXTRACTED]
  D:\DESKTOP\TIDS_ERP_WEB\src\ERP.API\Controllers\ApiControllerBase.cs →   _Bridges community 3 → community 5_

## Communities

### Community 0 - "Community 0"
_Managing user login input, validation, state, and submission for authentication._
Cohesion: 0.09
Nodes (11): AbstractValidator, CreateBranchCommandHandler, CreateBranchCommandValidator, CreateCompanyCommandHandler, CreateCompanyCommandValidator, GetBranchesQueryHandler, GetCompanyByIdQueryHandler, IdentityService (+3 more)

### Community 1 - "Community 1"

Cohesion: 0.1
Nodes (13): [error, setError], handleSubmit(), [loading, setLoading], [password, setPassword], passwordError, [remember, setRemember], [showPass, setShowPass], [success, setSuccess] (+5 more)

### Community 2 - "Community 2"

Cohesion: 0.12
Nodes (6): ApplicationUser, AuditableEntity, Branch, Company, IdentityUser, IMultiTenant

### Community 3 - "Community 3"

Cohesion: 0.14
Nodes (7): AdmLoginRequest, AuthController, GeneratePasswordRequest, AuthService, ControllerBase, IAuthService, MenuController

### Community 4 - "Community 4"
_This domain handles creation and retrieval of companies and their branches, encapsulating commands and queries for CRUD operations on company entities and their branch relationships._
Cohesion: 0.14
Nodes (7): AggregateRoot, AuditableEntity, IMultiTenant, Entity, ERPDbContext, IApplicationDbContext, IdentityDbContext

### Community 5 - "Community 5"
_Provides API endpoints for managing company and branch data._
Cohesion: 0.21
Nodes (4): ApiControllerBase, ApiControllerBase, BranchController, CompanyController

### Community 6 - "Community 6"
_Manages component dependencies, enabling decoupling and easier testing._
Cohesion: 0.18
Nodes (1): DependencyInjection

### Community 7 - "Community 7"
_Handles user identity management, including authentication and authorization._
Cohesion: 0.22
Nodes (2): AdminController, AssignMenuRequest

### Community 8 - "Community 8"

Cohesion: 0.25
Nodes (6): [activeTab, setActiveTab], allMenus, [assignedMenus, setAssignedMenus], hierarchy, isAssigned, [selectedId, setSelectedId]

### Community 9 - "Community 9"
_Encapsulates immutable, value-based entities compared by value, representing core domain concepts._
Cohesion: 0.33
Nodes (5): Icon, isActive, location, navigation, [sidebarOpen, setSidebarOpen]

### Community 10 - "Community 10"
_Interface for the application database context, enabling CRUD operations and data queries._
Cohesion: 0.4
Nodes (1): IIdentityService

### Community 11 - "Community 11"
_Provides access to the identity and details of the currently authenticated user._
Cohesion: 0.4
Nodes (2): Entity, IEquatable

### Community 12 - "Community 12"
_Provides access to information about the currently authenticated user, such as identity and claims._
Cohesion: 0.6
Nodes (1): ValueObject

### Community 13 - "Community 13"
_Represent significant happenings within the domain, enabling decoupled reacting systems._
Cohesion: 0.5
Nodes (3): data, Icon, stats

### Community 14 - "Community 14"
_Unable to determine domain due to missing code entities._
Cohesion: 0.5
Nodes (1): IAuthService

### Community 15 - "Community 15"
_Unable to determine domain due to missing code entities._
Cohesion: 0.67
Nodes (1): IApplicationDbContext

### Community 16 - "Community 16"
_Unable to determine domain due to missing code entities._
Cohesion: 0.67
Nodes (2): CurrentUserService, ICurrentUserService

### Community 17 - "Community 17"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 18 - "Community 18"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (1): ICurrentUserService

### Community 19 - "Community 19"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (1): AdmClient

### Community 20 - "Community 20"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (1): AdmClientMenu

### Community 21 - "Community 21"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (1): AdmCompanyMenu

### Community 22 - "Community 22"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (1): AdmGroup

### Community 23 - "Community 23"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (1): AdmGroupMenu

### Community 24 - "Community 24"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (1): AdmMenu

### Community 25 - "Community 25"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (1): AdmUser

### Community 26 - "Community 26"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (1): AdmUserMenu

### Community 27 - "Community 27"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (1): FmCompany

### Community 28 - "Community 28"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (1): IDomainEvent

### Community 29 - "Community 29"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 30 - "Community 30"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 31 - "Community 31"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 32 - "Community 32"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 33 - "Community 33"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 34 - "Community 34"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 35 - "Community 35"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 36 - "Community 36"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 37 - "Community 37"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 38 - "Community 38"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 39 - "Community 39"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 40 - "Community 40"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 41 - "Community 41"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 42 - "Community 42"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 43 - "Community 43"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 44 - "Community 44"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 45 - "Community 45"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 46 - "Community 46"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 47 - "Community 47"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 48 - "Community 48"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 49 - "Community 49"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 50 - "Community 50"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 51 - "Community 51"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 52 - "Community 52"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 53 - "Community 53"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 54 - "Community 54"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 55 - "Community 55"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 56 - "Community 56"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 57 - "Community 57"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 58 - "Community 58"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 59 - "Community 59"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 60 - "Community 60"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 61 - "Community 61"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 62 - "Community 62"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 63 - "Community 63"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 64 - "Community 64"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 65 - "Community 65"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 66 - "Community 66"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 67 - "Community 67"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 68 - "Community 68"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 69 - "Community 69"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

## Knowledge Gaps
- **40 isolated node(s):** `[activeTab, setActiveTab]`, `[selectedId, setSelectedId]`, `hierarchy`, `allMenus`, `[assignedMenus, setAssignedMenus]` (+35 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **Thin community `Community 17`** (2 nodes): `App.tsx`, `main.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 18`** (2 nodes): `ICurrentUserService.cs`, `ICurrentUserService`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 19`** (2 nodes): `AdmClient`, `AdmClient.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 20`** (2 nodes): `AdmClientMenu`, `AdmClientMenu.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 21`** (2 nodes): `AdmCompanyMenu`, `AdmCompanyMenu.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 22`** (2 nodes): `AdmGroup`, `AdmGroup.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 23`** (2 nodes): `AdmGroupMenu`, `AdmGroupMenu.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 24`** (2 nodes): `AdmMenu`, `AdmMenu.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 25`** (2 nodes): `AdmUser`, `AdmUser.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 26`** (2 nodes): `AdmUserMenu`, `AdmUserMenu.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 27`** (2 nodes): `FmCompany.cs`, `FmCompany`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 28`** (2 nodes): `DomainEvent.cs`, `IDomainEvent`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 29`** (1 nodes): `eslint.config.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 30`** (1 nodes): `vite.config.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 31`** (1 nodes): `vite-env.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 32`** (1 nodes): `Program.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 33`** (1 nodes): `ERP.API.AssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 34`** (1 nodes): `ERP.API.GlobalUsings.g.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 35`** (1 nodes): `ERP.API.MvcApplicationPartsAssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 36`** (1 nodes): `ERP.Application.AssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 37`** (1 nodes): `ERP.Application.GlobalUsings.g.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 38`** (1 nodes): `AuthContracts.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 39`** (1 nodes): `BranchContracts.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 40`** (1 nodes): `CompanyContracts.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 41`** (1 nodes): `ERP.Contracts.AssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 42`** (1 nodes): `ERP.Contracts.GlobalUsings.g.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 43`** (1 nodes): `ERP.Domain.AssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 44`** (1 nodes): `ERP.Domain.GlobalUsings.g.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 45`** (1 nodes): `DependencyInjection.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 46`** (1 nodes): `ERP.Identity.AssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 47`** (1 nodes): `ERP.Identity.GlobalUsings.g.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 48`** (1 nodes): `ERP.Infrastructure.AssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 49`** (1 nodes): `ERP.Infrastructure.GlobalUsings.g.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 50`** (1 nodes): `ERP.Persistence.AssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 51`** (1 nodes): `ERP.Persistence.GlobalUsings.g.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 52`** (1 nodes): `ERP.SharedKernel.AssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 53`** (1 nodes): `ERP.SharedKernel.GlobalUsings.g.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 54`** (1 nodes): `ERP.Modules.Purchase.Application.AssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 55`** (1 nodes): `ERP.Modules.Purchase.Application.GlobalUsings.g.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 56`** (1 nodes): `ERP.Modules.Purchase.Domain.AssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 57`** (1 nodes): `ERP.Modules.Purchase.Domain.GlobalUsings.g.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 58`** (1 nodes): `ERP.Modules.Purchase.Infrastructure.AssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 59`** (1 nodes): `ERP.Modules.Purchase.Infrastructure.GlobalUsings.g.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 60`** (1 nodes): `ERP.Modules.Purchase.Presentation.AssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 61`** (1 nodes): `ERP.Modules.Purchase.Presentation.GlobalUsings.g.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 62`** (1 nodes): `ERP.Modules.Sales.Application.AssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 63`** (1 nodes): `ERP.Modules.Sales.Application.GlobalUsings.g.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 64`** (1 nodes): `ERP.Modules.Sales.Domain.AssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 65`** (1 nodes): `ERP.Modules.Sales.Domain.GlobalUsings.g.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 66`** (1 nodes): `ERP.Modules.Sales.Infrastructure.AssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 67`** (1 nodes): `ERP.Modules.Sales.Infrastructure.GlobalUsings.g.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 68`** (1 nodes): `ERP.Modules.Sales.Presentation.AssemblyInfo.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 69`** (1 nodes): `ERP.Modules.Sales.Presentation.GlobalUsings.g.cs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.