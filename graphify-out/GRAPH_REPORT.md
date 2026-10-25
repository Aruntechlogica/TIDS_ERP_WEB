# Graph Report - great-mcclintock-67bcb3  (2026-10-25)

## Corpus Check
- 314 files · ~418,243 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3153 nodes · 6606 edges · 227 communities (159 shown, 68 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 385 edges (avg confidence: 0.79)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ec576230`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- .Success
- TIDS_ERP_WEB/frontend/src/components/Login.tsx
- Branch
- AuthService
- AggregateRoot
- .MapResult
- DependencyInjection
- AdminController
- TIDS_ERP_WEB/frontend/src/components/AdminDashboard.tsx
- TIDS_ERP_WEB/frontend/src/components/MainLayout.tsx
- IIdentityService
- Entity
- ValueObject
- TIDS_ERP_WEB/frontend/src/components/Dashboard.tsx
- IAuthService
- IApplicationDbContext
- CurrentUserService
- TIDS_ERP_WEB/src/ERP.Application/Common/Interfaces/ICurrentUserService.cs
- AdmClient
- AdmClientMenu
- AdmCompanyMenu
- AdmGroup
- AdmGroupMenu
- AdmMenu
- AdmUser
- AdmUserMenu
- TIDS_ERP_WEB/src/ERP.Domain/Entities/FmCompany.cs
- TIDS_ERP_WEB/src/ERP.SharedKernel/DomainEvent.cs
- Node.js Changelog
- .Ok
- UiDesignerController
- MenusController
- .NotFound
- UiCompiler
- SalesInvoice.tsx
- UiDesignerController
- SalesReturn.tsx
- UiFieldError
- ERP.Domain.Entities
- master.ts
- frontend/src/App.tsx
- MasterController
- devDependencies
- ERPDbContext
- AiChat
- MasterPage.tsx
- menus.ts
- UiDataEngine
- getToken
- SalesOrder.tsx
- DapperSqlQuery
- AiAssistant
- .DeleteAsync
- frontend/src/components/MainLayout.tsx
- MaterialReceiptController
- MasterMcpService
- ScreenDesigner.tsx
- MaterialReceipt.tsx
- MetadataStore
- UserManagement.tsx
- ERP.SharedKernel
- UiScreenDef
- companies.ts
- compilerOptions
- Result
- .MapResult
- Node.js
- WebAuthnController
- ERP.Application.Common.Interfaces
- Metadata-Driven UI — Plan
- generate.mjs
- MCP Integration — How It Works
- ScreenWizard.tsx
- compilerOptions
- UiController
- chat.ts
- .Run
- AssistantController
- src/ERP.Infrastructure/DependencyInjection.cs
- menuRoutes.ts
- UiResolver.cs
- UiPublisher
- IAuthService
- ERP.Contracts
- http
- Part 2 — Config-driven Master Screens (built this session)
- oracle-mcp/package.json
- UiResolver
- OtInvoiceItem
- IRequestHandler
- TIDS ERP — MCP Integration
- Screen Designer — create a screen and put it on a menu
- dashboard.ts
- ICurrentUserService
- CompaniesController
- .Eval
- admin.ts
- MenuController
- api
- designer.ts
- MasterDef
- ERP.Application.csproj
- FavoritesController
- ControllerBase
- .Handle
- GetCompanyByIdQueryHandler
- index.mjs
- .Where
- AuthService
- ERP.Modules.Purchase.Application.csproj
- ERP.Modules.Sales.Application.csproj
- extract-registry.mjs
- ERP.slnx
- t
- ERP.API.csproj
- .Handle
- MetadataPoller
- strip_identity_column.py
- tids-oracle
- assistant.ts
- McpApiKeyMiddleware
- ERP.Infrastructure.csproj
- .AddSalesModule
- .AddPurchaseModule
- ERP.Persistence.csproj
- ERP.Identity.csproj
- ValueObject
- SrcPlan
- ERP.Application
- .AddUiMetadata
- src/ERP.Contracts/AuthContracts.cs
- ERP.Modules.Purchase.Infrastructure.csproj
- ERP.Modules.Sales.Infrastructure.csproj
- findMenus
- Workflow: graphify
- React + TypeScript + Vite
- frontend/src/vite-env.d.ts
- tsconfig.json
- AdmGroupMenu
- FmCompany
- FmDivision
- FmExchangeRate
- FmMainAccount
- FmMainSub
- FmSubCurr
- OmCity
- OmCustComp
- OmCustCompDivn
- OmCustCompPriceList
- OmCustCreditDiv
- OmCustGroup
- OmCustomer
- OmCustPaymentTerm
- OmItemGroup
- OmItemGroupDivision
- OmItemSubGroup
- OmItemSubType
- OmItemType
- OmItemUom
- OmPriceList
- OmReason
- OmSalesmanComp
- OmSalesmanCompDivn
- OmSuppBank
- OmSuppCategory
- OmSuppItem
- OmSupplier
- OmSuppTerm
- OmTerm
- OmUom
- OtCustSaleRetItem
- OtCustSaleRetTax
- OtGrExp
- OtGrHead
- OtGrItem
- OtGrTax
- OtInvoiceHead
- OtInvoiceTax
- npm
- npx
- rules/graphify.md
- CLAUDE.md
- corepack

## God Nodes (most connected - your core abstractions)
1. `Node.js Changelog` - 315 edges
2. `ERPDbContext` - 110 edges
3. `ERP.Domain.Entities` - 101 edges
4. `UiDataEngine` - 58 edges
5. `InvoiceController` - 51 edges
6. `ERP.Application.Common.Interfaces` - 46 edges
7. `getToken()` - 44 edges
8. `UiCompiler` - 42 edges
9. `IApplicationDbContext` - 42 edges
10. `MasterController` - 37 edges

## Surprising Connections (you probably didn't know these)
- `CompanySwitcher()` --indirect_call--> `q()`  [INFERRED]
  frontend/src/components/CompanySwitcher.tsx → tools/ui-import/generate.mjs
- `MenuSearch()` --indirect_call--> `q()`  [INFERRED]
  frontend/src/components/MenuSearch.tsx → tools/ui-import/generate.mjs
- `SalesInvoice()` --indirect_call--> `q()`  [INFERRED]
  frontend/src/components/SalesInvoice.tsx → tools/ui-import/generate.mjs
- `ItemPullModal()` --indirect_call--> `q()`  [INFERRED]
  frontend/src/components/SalesInvoice.tsx → tools/ui-import/generate.mjs
- `SalesReturn()` --indirect_call--> `q()`  [INFERRED]
  frontend/src/components/SalesReturn.tsx → tools/ui-import/generate.mjs

## Import Cycles
- None detected.

## Communities (227 total, 68 thin omitted)

### Community 0 - ".Success"
Cohesion: 0.13
Nodes (6): ERPDbContext, IApplicationDbContext, IdentityDbContext, IdentityService, IIdentityService, Result

### Community 1 - "TIDS_ERP_WEB/frontend/src/components/Login.tsx"
Cohesion: 0.10
Nodes (13): [error, setError], handleSubmit(), [loading, setLoading], [password, setPassword], passwordError, [remember, setRemember], [showPass, setShowPass], [success, setSuccess] (+5 more)

### Community 2 - "Branch"
Cohesion: 0.12
Nodes (6): ApplicationUser, AuditableEntity, Branch, Company, IdentityUser, IMultiTenant

### Community 3 - "AuthService"
Cohesion: 0.18
Nodes (5): AdmLoginRequest, AuthController, GeneratePasswordRequest, AuthService, IAuthService

### Community 4 - "AggregateRoot"
Cohesion: 0.29
Nodes (4): AggregateRoot, AuditableEntity, IMultiTenant, Entity

### Community 5 - ".MapResult"
Cohesion: 0.21
Nodes (4): ApiControllerBase, ApiControllerBase, BranchController, CompanyController

### Community 8 - "TIDS_ERP_WEB/frontend/src/components/AdminDashboard.tsx"
Cohesion: 0.25
Nodes (6): [activeTab, setActiveTab], allMenus, [assignedMenus, setAssignedMenus], hierarchy, isAssigned, [selectedId, setSelectedId]

### Community 9 - "TIDS_ERP_WEB/frontend/src/components/MainLayout.tsx"
Cohesion: 0.33
Nodes (5): Icon, isActive, location, navigation, [sidebarOpen, setSidebarOpen]

### Community 11 - "Entity"
Cohesion: 0.12
Nodes (9): Entity, IEquatable, IReadOnlyCollection, List, AggregateRoot, DateTime, DomainEvent, IDomainEvent (+1 more)

### Community 13 - "TIDS_ERP_WEB/frontend/src/components/Dashboard.tsx"
Cohesion: 0.50
Nodes (3): data, Icon, stats

### Community 70 - "Node.js Changelog"
Cohesion: 0.01
Nodes (315): 2009.06.11, Version 0.0.3, 2009.06.13, Version 0.0.4, 2009.06.18, Version 0.0.5, 2009.06.24, Version 0.0.6, 2009.06.30, Version 0.1.0, 2009.07.27, Version 0.1.1, 2009.08.01, Version 0.1.2, 2009.08.06, Version 0.1.3 (+307 more)

### Community 71 - ".Ok"
Cohesion: 0.05
Nodes (55): AddCustCompDivnDto, ItemSnap, HttpGet, HttpPost, IActionResult, List, Task, AdminController (+47 more)

### Community 72 - "UiDesignerController"
Cohesion: 0.06
Nodes (48): Alias, BExtra, BField, Body, BPlan, BSection, BSlot, ConcurrentDictionary (+40 more)

### Community 73 - "MenusController"
Cohesion: 0.08
Nodes (28): Authorize, HttpGet, HttpPost, HttpPut, IActionResult, List, string, Task (+20 more)

### Community 74 - ".NotFound"
Cohesion: 0.08
Nodes (35): CancellationToken, DateTime, HttpGet, HttpPost, HttpPut, IActionResult, List, Task (+27 more)

### Community 75 - "UiCompiler"
Cohesion: 0.07
Nodes (34): Issues, JavaScriptEncoder, JsonSerializerOptions, Source, CancellationToken, Field, Func, GeneratedRegex (+26 more)

### Community 76 - "SalesInvoice.tsx"
Cohesion: 0.07
Nodes (59): asStr(), creditLimitOf(), CSV_COLS, csvCell(), DATE_PRESETS, DateFilterModal(), DatePreset, dateRangeFor() (+51 more)

### Community 77 - "UiDesignerController"
Cohesion: 0.07
Nodes (36): GenerateRequest, RowRequest, CancellationToken, HttpGet, IActionResult, Task, CancellationToken, HttpGet (+28 more)

### Community 78 - "SalesReturn.tsx"
Cohesion: 0.07
Nodes (57): asStr(), csvCell(), DATE_PRESETS, DateFilterModal(), DatePreset, dateRangeFor(), emptyHeader(), formatPrettyDate() (+49 more)

### Community 79 - "UiFieldError"
Cohesion: 0.10
Nodes (33): Fields, UiDocument, Dictionary, GeneratedRegex, IDictionary, IReadOnlyDictionary, IReadOnlyList, IReadOnlySet (+25 more)

### Community 80 - "ERP.Domain.Entities"
Cohesion: 0.05
Nodes (32): ERP.Domain.Entities, ERP.Identity, DbSet, IApplicationDbContext, AdmClient, AdmClientMenu, AdmCompanyMenu, AdmGroup (+24 more)

### Community 81 - "master.ts"
Cohesion: 0.11
Nodes (45): asNum(), asStr(), CustomerCompanies(), KEY_FIELDS, Nav, NAV_META, NAVS, asStr() (+37 more)

### Community 82 - "frontend/src/App.tsx"
Cohesion: 0.06
Nodes (38): GuestOnly(), MasterFormRoute(), MasterRoute(), RequireAuth(), RequireSuperAdmin(), MetaFormRoute(), MetaListRoute(), useScreen() (+30 more)

### Community 83 - "MasterController"
Cohesion: 0.13
Nodes (18): char, hasMore, rows, SaveError, Dictionary, HttpDelete, HttpGet, HttpPost (+10 more)

### Community 84 - "devDependencies"
Cohesion: 0.04
Nodes (47): eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-react-refresh, dependencies, lucide-react, react, react-dom (+39 more)

### Community 85 - "ERPDbContext"
Cohesion: 0.04
Nodes (30): IdentityRole, IPublisher, ModelBuilder, DateTime, FmSubAccount, DateTime, OmCustGroupType, DateTime (+22 more)

### Community 86 - "AiChat"
Cohesion: 0.10
Nodes (21): Call, message, CancellationToken, Dictionary, IConfiguration, IHttpClientFactory, ILogger, int (+13 more)

### Community 87 - "MasterPage.tsx"
Cohesion: 0.12
Nodes (33): asStr(), Cell(), emptyForm(), FieldInput(), groupFields(), Lines, MasterForm(), MasterPage() (+25 more)

### Community 88 - "menus.ts"
Cohesion: 0.14
Nodes (34): blank(), MenuEntryForm(), Props, toOptions(), emptyPerm(), MenuManagement(), PERM_FIELDS, PermKey (+26 more)

### Community 89 - "UiDataEngine"
Cohesion: 0.14
Nodes (17): ConditionalWeakTable, Dictionary, Error, Exception, Func, IMemoryCache, int, JsonElement (+9 more)

### Community 90 - "getToken"
Cohesion: 0.14
Nodes (25): App(), ProfileDialog(), Props, clearRememberedUser(), decodeJwt(), getRememberedUser(), getToken(), getUserId() (+17 more)

### Community 91 - "SalesOrder.tsx"
Cohesion: 0.13
Nodes (33): asStr(), creditLimitOf(), CSV_COLS, csvCell(), htmlEsc(), InlineSoTax(), money(), num() (+25 more)

### Community 92 - "DapperSqlQuery"
Cohesion: 0.11
Nodes (20): CommandDefinition, ERP.Persistence.Services, ICustomQueryParameter, IDbCommand, IDbConnection, IDbTransaction, IConfiguration, IServiceCollection (+12 more)

### Community 93 - "AiAssistant"
Cohesion: 0.14
Nodes (18): Description, McpServerTool, CancellationToken, IConfiguration, IHttpClientFactory, ILogger, IReadOnlyList, List (+10 more)

### Community 94 - ".DeleteAsync"
Cohesion: 0.21
Nodes (10): Action, P, CancellationToken, DynamicParameters, IDictionary, List, Task, UiDataResult (+2 more)

### Community 95 - "frontend/src/components/MainLayout.tsx"
Cohesion: 0.12
Nodes (25): cacheKeyFor(), hrefFor(), MainLayout(), MenuNode, readMenuCache(), writeMenuCache(), basePath(), MenuTabs() (+17 more)

### Community 96 - "MaterialReceiptController"
Cohesion: 0.18
Nodes (16): CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult, lines (+8 more)

### Community 97 - "MasterMcpService"
Cohesion: 0.16
Nodes (10): Dictionary, IReadOnlyList, JsonElement, List, ok, PropertyInfo, result, Task (+2 more)

### Community 98 - "ScreenDesigner.tsx"
Cohesion: 0.10
Nodes (21): Add, addRow(), camel(), Change, dropRow(), Edit, FieldsTab(), guessLabel() (+13 more)

### Community 99 - "MaterialReceipt.tsx"
Cohesion: 0.15
Nodes (25): ItemUomPicker(), Props, asStr(), MaterialReceipt(), money(), MrvForm(), num(), Opt (+17 more)

### Community 100 - "MetadataStore"
Cohesion: 0.11
Nodes (20): DocRow, IServiceScopeFactory, SemaphoreSlim, Snapshot, CancellationToken, DateTime, ILogger, IReadOnlyCollection (+12 more)

### Community 101 - "UserManagement.tsx"
Cohesion: 0.17
Nodes (23): DivOpt, EditTarget, emptyForm(), LocOpt, UserFormModal(), UserManagement(), api(), CompanyOpt (+15 more)

### Community 102 - "ERP.SharedKernel"
Cohesion: 0.10
Nodes (14): ERP.SharedKernel, Guid, Branch, Guid, IReadOnlyCollection, List, Company, DateTime (+6 more)

### Community 103 - "UiScreenDef"
Cohesion: 0.18
Nodes (21): SourceRow, Dictionary, SrcBuild, IEnumerable, IReadOnlyDictionary, IReadOnlyList, JsonElement, LocalText (+13 more)

### Community 104 - "companies.ts"
Cohesion: 0.16
Nodes (21): CompanySwitcher(), initials(), Props, asStr(), buildRevenue(), CompanyRevenue(), api(), Company (+13 more)

### Community 105 - "compilerOptions"
Cohesion: 0.08
Nodes (24): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection, moduleResolution (+16 more)

### Community 106 - "Result"
Cohesion: 0.17
Nodes (13): RoleManager, Task, IIdentityService, DateTime, Guid, IJwtTokenGenerator, AuthResponse, ERPDbContext (+5 more)

### Community 107 - ".MapResult"
Cohesion: 0.12
Nodes (16): ActionResult, ERP.Application.Companies.Queries.GetCompanyById, ERP.Application.Companies.Commands.CreateCompany, ISender, ApiControllerBase, HttpGet, HttpPost, IActionResult (+8 more)

### Community 108 - "Node.js"
Cohesion: 0.08
Nodes (23): API documentation, Building Node.js, Collaborator emeriti, Collaborators, Contributing to Node.js, Current and LTS releases, Current project team members, Download (+15 more)

### Community 109 - "WebAuthnController"
Cohesion: 0.18
Nodes (15): AuthenticatorAssertionRawResponse, AuthenticatorAttestationRawResponse, IFido2, AllowAnonymous, Authorize, HttpDelete, HttpGet, HttpPost (+7 more)

### Community 110 - "ERP.Application.Common.Interfaces"
Cohesion: 0.17
Nodes (6): ERP.API.Controllers, ERP.API.Metadata, ERP.API.Mcp, ERP.Persistence, ERP.Application.Common.Interfaces, ERP.API.Masters

### Community 111 - "Metadata-Driven UI — Plan"
Cohesion: 0.09
Nodes (22): 10. Phases, 11. Data change vs. code change, after this work, 12. Risks, 13. Decisions needed before Phase 0, 1. What the research found, 2. Design principles, 3. Architecture, 4.1 Authoring tables (+14 more)

### Community 112 - "generate.mjs"
Cohesion: 0.09
Nodes (16): ALIASES, backend, HOOKS, ids, js(), lookupFor(), lookups, masterKeys (+8 more)

### Community 113 - "MCP Integration — How It Works"
Cohesion: 0.09
Nodes (20): 1. ERP‑as‑MCP‑server (`ErpMcpTools`), 2. Oracle developer MCP (`tools/oracle-mcp`), 3. The shared tool surface (used by both #1 and the in‑app chat), Configuration (`.mcp.json`), Configuration reference, File map, `IAiAssistant` — whitelisted reports, `IAiChat` — free‑form chat with *proposed* creates (+12 more)

### Community 114 - "ScreenWizard.tsx"
Cohesion: 0.12
Nodes (16): Choice, ICONS, ScreenWizard(), STEPS, TablePicker(), TemplateStep(), WIDGET, createFromTemplate() (+8 more)

### Community 115 - "compilerOptions"
Cohesion: 0.10
Nodes (20): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, moduleResolution, noEmit (+12 more)

### Community 116 - "UiController"
Cohesion: 0.26
Nodes (12): PublishRequest, Authorize, CancellationToken, DateTime, HttpGet, HttpPost, IActionResult, IConfiguration (+4 more)

### Community 117 - "chat.ts"
Cohesion: 0.17
Nodes (12): ChatErp(), api(), ChatReply, ChatTurn, confirmCreate(), ConfirmResult, CreatePlan, sendChat() (+4 more)

### Community 118 - ".Run"
Cohesion: 0.28
Nodes (11): CancellationToken, Dictionary, Func, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult (+3 more)

### Community 119 - "AssistantController"
Cohesion: 0.18
Nodes (14): ERP.API.Ai, CancellationToken, Dictionary, HttpGet, HttpPost, IActionResult, JsonElement, List (+6 more)

### Community 120 - "src/ERP.Infrastructure/DependencyInjection.cs"
Cohesion: 0.12
Nodes (11): ERP.Infrastructure.Security, ERP.Infrastructure.Services, ERP.Infrastructure, IConfiguration, IServiceCollection, DependencyInjection, DateTime, Guid (+3 more)

### Community 121 - "menuRoutes.ts"
Cohesion: 0.18
Nodes (14): Hit, MenuSearch(), Props, MenuItem, MASTERS, MENU_ROUTES, NAME_ALIASES, nameVariants() (+6 more)

### Community 122 - "UiResolver.cs"
Cohesion: 0.15
Nodes (13): UiMenuLink, ClientAction, ClientField, ClientFlag, ClientList, ClientLookup, ClientMenu, ClientPull (+5 more)

### Community 123 - "UiPublisher"
Cohesion: 0.22
Nodes (10): CancellationToken, DateTime, ILogger, IReadOnlyList, string, Task, ActiveRow, UiPublishedVersion (+2 more)

### Community 124 - "IAuthService"
Cohesion: 0.17
Nodes (11): AdmLoginRequest, AllowAnonymous, CancellationToken, HttpPost, IActionResult, Task, AdmLoginRequest, AuthController (+3 more)

### Community 125 - "ERP.Contracts"
Cohesion: 0.19
Nodes (11): ERP.Application.Branches.Queries.GetBranches, ERP.Application.Branches.Commands.CreateBranch, ERP.Contracts, CancellationToken, IReadOnlyList, Task, GetBranchesQuery, GetBranchesQueryHandler (+3 more)

### Community 126 - "http"
Cohesion: 0.13
Nodes (15): ASPNETCORE_ENVIRONMENT, applicationUrl, commandName, dotnetRunMessages, environmentVariables, launchBrowser, applicationUrl, commandName (+7 more)

### Community 127 - "Part 2 — Config-driven Master Screens (built this session)"
Cohesion: 0.13
Nodes (14): 1.1 Data model, 1.2 Backend — resolving a user's menus, 1.3 Frontend — rendering the sidebar, 1.4 Menu → page resolution, 2.1 The problem, 2.2 The solution — one engine, config per master, 2.3 Backend, 2.4 Frontend (+6 more)

### Community 128 - "oracle-mcp/package.json"
Cohesion: 0.13
Nodes (14): @modelcontextprotocol/sdk, oracledb, bin, tids-oracle-mcp, dependencies, @modelcontextprotocol/sdk, oracledb, description (+6 more)

### Community 129 - "UiResolver"
Cohesion: 0.22
Nodes (7): IReadOnlyDictionary, IReadOnlySet, UiRegistry, IMemoryCache, JsonElement, CacheKey, UiResolver

### Community 130 - "OtInvoiceItem"
Cohesion: 0.10
Nodes (10): DateTime, FmCurrency, DateTime, FmDepartment, DateTime, OmArea, DateTime, OmCountry (+2 more)

### Community 131 - "IRequestHandler"
Cohesion: 0.15
Nodes (8): AbstractValidator, CreateBranchCommandHandler, CreateBranchCommandValidator, CreateCompanyCommandHandler, CreateCompanyCommandValidator, GetBranchesQueryHandler, GetCompanyByIdQueryHandler, IRequestHandler

### Community 132 - "TIDS ERP — MCP Integration"
Cohesion: 0.14
Nodes (13): 1. What it is, 2. Endpoint & URL, 3. Authentication, 4. Tools exposed, 5. Safety model, 6. Connecting a client, 7. Operations checklist, 8. Extending the tool surface (+5 more)

### Community 133 - "Screen Designer — create a screen and put it on a menu"
Cohesion: 0.14
Nodes (13): 10. Quick checklist, 1. Before you start, 2. Create the screen from a template, 3. Shape the fields (tab **Fields**), 4. Arrange the layout (tab **Layout**), 5. Assign the screen to a menu (tab **Menus**), 6. Variants (tab **Variants**, optional), 7. Settings (tab **Settings**) (+5 more)

### Community 134 - "dashboard.ts"
Cohesion: 0.22
Nodes (10): Dashboard(), DIST_COLORS, pct(), api(), DashboardSummary, DistributionSlice, fetchDashboard(), Kpi (+2 more)

### Community 135 - "ICurrentUserService"
Cohesion: 0.17
Nodes (10): IHttpContextAccessor, CancellationToken, HttpGet, IActionResult, Task, DashboardController, Guid, ICurrentUserService (+2 more)

### Community 136 - "CompaniesController"
Cohesion: 0.36
Nodes (7): CancellationToken, HttpGet, HttpPost, IActionResult, Task, CompaniesController, SelectCompanyRequest

### Community 137 - ".Eval"
Cohesion: 0.32
Nodes (4): Func, IReadOnlySet, JsonElement, UiLogic

### Community 138 - "admin.ts"
Cohesion: 0.44
Nodes (10): AdminDashboard(), AdminUser, api(), Company, fetchAllMenus(), fetchCompanies(), fetchPermissions(), fetchUsersByCompany() (+2 more)

### Community 139 - "MenuController"
Cohesion: 0.20
Nodes (7): MenuDto, HttpGet, IActionResult, IEnumerable, Task, MenuController, MenuDto

### Community 140 - "api"
Cohesion: 0.20
Nodes (11): HistoryTab(), ScreenDesigner(), TablesStep(), api(), getMaster(), listMasterPage(), deleteRow(), getDraft() (+3 more)

### Community 141 - "designer.ts"
Cohesion: 0.18
Nodes (10): CompileResult, Draft, KEYS, PlanExtra, PlanField, PublishResult, Row, Template (+2 more)

### Community 142 - "MasterDef"
Cohesion: 0.20
Nodes (8): Label, Field, IReadOnlyDictionary, IReadOnlyList, Type, MasterDef, MasterField, MasterRegistry

### Community 143 - "ERP.Application.csproj"
Cohesion: 0.18
Nodes (9): AutoMapper (16.1.1), FluentValidation (12.1.1), FluentValidation.DependencyInjectionExtensions (12.1.1), Microsoft.EntityFrameworkCore (10.0.9), net10.0, MediatR (14.1.0), Microsoft.NET.Sdk, net10.0 (+1 more)

### Community 144 - "FavoritesController"
Cohesion: 0.27
Nodes (7): HttpDelete, HttpGet, HttpPost, IActionResult, Task, FavoritesController, PinRequest

### Community 145 - "ControllerBase"
Cohesion: 0.20
Nodes (8): ControllerBase, MenuController, IWebHostEnvironment, string, InvoiceReportController, IWebHostEnvironment, string, SalesReturnReportController

### Community 146 - ".Handle"
Cohesion: 0.31
Nodes (7): IRequest, CancellationToken, Guid, Task, CreateCompanyCommand, CreateCompanyCommandHandler, CreateCompanyCommandValidator

### Community 147 - "GetCompanyByIdQueryHandler"
Cohesion: 0.29
Nodes (7): CancellationToken, Task, GetCompanyByIdQuery, GetCompanyByIdQueryHandler, CompanyDto, CreateCompanyRequest, UpdateCompanyRequest

### Community 148 - "index.mjs"
Cohesion: 0.20
Nodes (4): READ_TOOLS, server, transport, WRITE_TOOL

### Community 149 - ".Where"
Cohesion: 0.25
Nodes (3): ScreenPlan, GeneratedRegex, Regex

### Community 150 - "AuthService"
Cohesion: 0.42
Nodes (4): CancellationToken, IConfiguration, Task, AuthService

### Community 151 - "ERP.Modules.Purchase.Application.csproj"
Cohesion: 0.22
Nodes (6): net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk

### Community 152 - "ERP.Modules.Sales.Application.csproj"
Cohesion: 0.22
Nodes (6): net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk

### Community 153 - "extract-registry.mjs"
Cohesion: 0.22
Nodes (8): entry, esbuild, file, iconImport, icons, masters, root, stubs

### Community 154 - "ERP.slnx"
Cohesion: 0.29
Nodes (5): net10.0, MediatR (14.1.0), Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk

### Community 155 - "t"
Cohesion: 0.32
Nodes (7): ItemPicker(), Props, SearchableSelect(), ItemHit, searchItems(), t(), q()

### Community 156 - "ERP.API.csproj"
Cohesion: 0.25
Nodes (7): FastReport.Core (2025.1.18), Fido2.AspNet (4.0.1), Microsoft.AspNetCore.OpenApi (10.0.9), ModelContextProtocol.AspNetCore (2.0.0), Scalar.AspNetCore (2.16.10), Microsoft.NET.Sdk.Web, net10.0

### Community 157 - ".Handle"
Cohesion: 0.43
Nodes (6): CancellationToken, Guid, Task, CreateBranchCommand, CreateBranchCommandHandler, CreateBranchCommandValidator

### Community 158 - "MetadataPoller"
Cohesion: 0.29
Nodes (5): BackgroundService, CancellationToken, Task, TimeSpan, MetadataPoller

### Community 159 - "strip_identity_column.py"
Cohesion: 0.33
Nodes (6): main(), Strip an identity column from an Oracle export script.  Exports from SQL Devel, Split a comma-separated list, ignoring commas inside quotes or brackets., Return (cleaned sql, statements changed, statements skipped)., split_top_level(), strip()

### Community 160 - "tids-oracle"
Cohesion: 0.29
Nodes (6): ORACLE_CONNECT, ORACLE_MCP_ALLOW_WRITES, ORACLE_PASSWORD, ORACLE_USER, node, tids-oracle

### Community 161 - "assistant.ts"
Cohesion: 0.62
Nodes (5): AskErp(), api(), askErp(), AskResult, fetchSuggestions()

### Community 162 - "McpApiKeyMiddleware"
Cohesion: 0.38
Nodes (4): HttpContext, IApplicationBuilder, string, McpApiKeyMiddleware

### Community 163 - "ERP.Infrastructure.csproj"
Cohesion: 0.29
Nodes (6): BCrypt.Net-Next (4.2.0), Microsoft.AspNetCore.Authentication.JwtBearer (10.0.9), Serilog.AspNetCore (10.0.0), net10.0, System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk

### Community 164 - ".AddSalesModule"
Cohesion: 0.33
Nodes (4): ERP.Modules.Sales.Infrastructure, IConfiguration, IServiceCollection, DependencyInjection

### Community 165 - ".AddPurchaseModule"
Cohesion: 0.33
Nodes (4): ERP.Modules.Purchase.Infrastructure, IConfiguration, IServiceCollection, DependencyInjection

### Community 166 - "ERP.Persistence.csproj"
Cohesion: 0.33
Nodes (5): Dapper (2.1.79), Oracle.EntityFrameworkCore (10.23.26200), net10.0, Microsoft.AspNetCore.Identity.EntityFrameworkCore (10.0.9), Microsoft.NET.Sdk

### Community 167 - "ERP.Identity.csproj"
Cohesion: 0.33
Nodes (5): Microsoft.IdentityModel.Tokens (8.19.1), net10.0, Microsoft.AspNetCore.Identity.EntityFrameworkCore (10.0.9), System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk

### Community 169 - "SrcPlan"
Cohesion: 0.40
Nodes (5): Column, ParentField, IReadOnlyDictionary, IReadOnlyList, SrcPlan

### Community 170 - "ERP.Application"
Cohesion: 0.40
Nodes (3): ERP.Application, IServiceCollection, DependencyInjection

### Community 171 - ".AddUiMetadata"
Cohesion: 0.40
Nodes (3): IConfiguration, IServiceCollection, MetadataServiceCollectionExtensions

### Community 172 - "src/ERP.Contracts/AuthContracts.cs"
Cohesion: 0.40
Nodes (4): LoginRequest, RefreshTokenRequest, RegisterRequest, UserDto

### Community 173 - "ERP.Modules.Purchase.Infrastructure.csproj"
Cohesion: 0.40
Nodes (4): net10.0, Microsoft.Extensions.Configuration.Abstractions (10.0.9), Microsoft.Extensions.DependencyInjection.Abstractions (10.0.9), Microsoft.NET.Sdk

### Community 174 - "ERP.Modules.Sales.Infrastructure.csproj"
Cohesion: 0.40
Nodes (4): net10.0, Microsoft.Extensions.Configuration.Abstractions (10.0.9), Microsoft.Extensions.DependencyInjection.Abstractions (10.0.9), Microsoft.NET.Sdk

### Community 175 - "findMenus"
Cohesion: 0.50
Nodes (4): MenusTab(), NameStep(), findMenus(), saveRow()

## Knowledge Gaps
- **790 isolated node(s):** `node`, `ORACLE_USER`, `ORACLE_PASSWORD`, `ORACLE_CONNECT`, `ORACLE_MCP_ALLOW_WRITES` (+785 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **68 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ERPDbContext` connect `ERPDbContext` to `.Success`, `OtInvoiceItem`, `ICurrentUserService`, `CompaniesController`, `ControllerBase`, `AdmGroupMenu`, `FmCompany`, `FmDivision`, `FmExchangeRate`, `FmMainAccount`, `FmMainSub`, `FmSubCurr`, `OmCity`, `OmCustComp`, `OmCustCompDivn`, `OmCustCompPriceList`, `OmCustCreditDiv`, `OmCustGroup`, `OmCustomer`, `OmCustPaymentTerm`, `OmItemGroup`, `OmItemGroupDivision`, `OmItemSubGroup`, `OmItemSubType`, `.Ok`, `OmItemType`, `OmItemUom`, `.NotFound`, `OmPriceList`, `OmReason`, `UiDesignerController`, `OmSalesmanComp`, `OmSalesmanCompDivn`, `ERP.Domain.Entities`, `OmSuppBank`, `OmSuppCategory`, `MasterController`, `OmSuppItem`, `OmSupplier`, `OmSuppTerm`, `OmTerm`, `OmUom`, `UiDataEngine`, `OtCustSaleRetItem`, `OtCustSaleRetTax`, `OtGrExp`, `OtGrHead`, `OtGrItem`, `OtGrTax`, `MaterialReceiptController`, `MasterMcpService`, `OtInvoiceHead`, `OtInvoiceTax`, `ERP.SharedKernel`, `UiController`, `UiPublisher`?**
  _High betweenness centrality (0.057) - this node is a cross-community bridge._
- **Why does `ERP.Application.Common.Interfaces` connect `ERP.Application.Common.Interfaces` to `ICurrentUserService`, `MenuController`, `.Handle`, `GetCompanyByIdQueryHandler`, `.Handle`, `.Ok`, `MenusController`, `.NotFound`, `UiCompiler`, `UiFieldError`, `ERP.Domain.Entities`, `DapperSqlQuery`, `AiAssistant`, `.DeleteAsync`, `MaterialReceiptController`, `MetadataStore`, `Result`, `WebAuthnController`, `AssistantController`, `src/ERP.Infrastructure/DependencyInjection.cs`, `UiPublisher`, `IAuthService`, `ERP.Contracts`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Why does `InvoiceController` connect `.Ok` to `ControllerBase`, `ERPDbContext`, `UiDesignerController`, `ICurrentUserService`?**
  _High betweenness centrality (0.017) - this node is a cross-community bridge._
- **What connects `node`, `ORACLE_USER`, `ORACLE_PASSWORD` to the rest of the system?**
  _790 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `.Success` be split into smaller, more focused modules?**
  _Cohesion score 0.13333333333333333 - nodes in this community are weakly interconnected._
- **Should `TIDS_ERP_WEB/frontend/src/components/Login.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._
- **Should `Branch` be split into smaller, more focused modules?**
  _Cohesion score 0.11764705882352941 - nodes in this community are weakly interconnected._