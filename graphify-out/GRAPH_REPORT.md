# Graph Report - great-mcclintock-67bcb3  (2026-10-25)

## Corpus Check
- 327 files · ~440,209 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3319 nodes · 7090 edges · 216 communities (166 shown, 50 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 436 edges (avg confidence: 0.79)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b17b2266`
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
- OmCustCreditDiv
- OmCustGroup
- OmCustPaymentTerm
- OmItemSubGroup
- OmItemSubType
- OmReason
- OmSalesmanCompDivn
- OmSuppBank
- OmSuppCategory
- OmTerm
- OmUom
- OtGrHead
- OmItemType
- OtInvoiceTax
- npm
- npx
- rules/graphify.md
- CLAUDE.md
- corepack
- OmSalesman
- OmSuppBank
- OmSuppItem
- OtCustSaleRetItem
- AGENTS.md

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
10. `UiDesignerController` - 39 edges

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

## Communities (216 total, 50 thin omitted)

### Community 0 - ".Success"
Cohesion: 0.25
Nodes (3): ERPDbContext, IApplicationDbContext, IdentityDbContext

### Community 1 - "TIDS_ERP_WEB/frontend/src/components/Login.tsx"
Cohesion: 0.10
Nodes (13): [error, setError], handleSubmit(), [loading, setLoading], [password, setPassword], passwordError, [remember, setRemember], [showPass, setShowPass], [success, setSuccess] (+5 more)

### Community 2 - "Branch"
Cohesion: 0.18
Nodes (5): ApplicationUser, AuditableEntity, Branch, IdentityUser, IMultiTenant

### Community 3 - "AuthService"
Cohesion: 0.20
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
Cohesion: 0.07
Nodes (35): Fold(), Group(), Segment(), TextIn(), Toggle(), formulaInputs(), DepRow, FillAdder() (+27 more)

### Community 13 - "TIDS_ERP_WEB/frontend/src/components/Dashboard.tsx"
Cohesion: 0.50
Nodes (3): data, Icon, stats

### Community 70 - "Node.js Changelog"
Cohesion: 0.01
Nodes (315): 2009.06.11, Version 0.0.3, 2009.06.13, Version 0.0.4, 2009.06.18, Version 0.0.5, 2009.06.24, Version 0.0.6, 2009.06.30, Version 0.1.0, 2009.07.27, Version 0.1.1, 2009.08.01, Version 0.1.2, 2009.08.06, Version 0.1.3 (+307 more)

### Community 71 - ".Ok"
Cohesion: 0.17
Nodes (13): CancellationToken, HttpDelete, HttpGet, HttpPost, IActionResult, string, Task, AddCustCompDivnDto (+5 more)

### Community 72 - "UiDesignerController"
Cohesion: 0.12
Nodes (23): BPlan, ConcurrentDictionary, JsonNode, KeyValuePair, CancellationToken, HttpGet, HttpPost, IActionResult (+15 more)

### Community 73 - "MenusController"
Cohesion: 0.14
Nodes (17): Authorize, HttpGet, HttpPost, HttpPut, IActionResult, List, string, Task (+9 more)

### Community 74 - ".NotFound"
Cohesion: 0.14
Nodes (21): CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult, lines (+13 more)

### Community 75 - "UiCompiler"
Cohesion: 0.05
Nodes (52): Issues, JavaScriptEncoder, JsonSerializerOptions, Source, SourceRow, CancellationToken, Dictionary, Field (+44 more)

### Community 76 - "SalesInvoice.tsx"
Cohesion: 0.12
Nodes (32): asStr(), creditLimitOf(), CSV_COLS, csvCell(), DATE_PRESETS, DateFilterModal(), DatePreset, dateRangeFor() (+24 more)

### Community 77 - "UiDesignerController"
Cohesion: 0.07
Nodes (32): CommandDefinition, IDbConnection, IDbTransaction, CancellationToken, HttpGet, IActionResult, IWebHostEnvironment, string (+24 more)

### Community 78 - "SalesReturn.tsx"
Cohesion: 0.08
Nodes (47): asStr(), csvCell(), DATE_PRESETS, DateFilterModal(), DatePreset, dateRangeFor(), emptyHeader(), formatPrettyDate() (+39 more)

### Community 79 - "UiFieldError"
Cohesion: 0.10
Nodes (33): Fields, UiDocument, Dictionary, GeneratedRegex, IDictionary, IReadOnlyDictionary, IReadOnlyList, IReadOnlySet (+25 more)

### Community 80 - "ERP.Domain.Entities"
Cohesion: 0.04
Nodes (37): ERP.Domain.Entities, DbSet, IApplicationDbContext, AdmClient, AdmClientMenu, AdmCompanyMenu, AdmGroup, DateTime (+29 more)

### Community 81 - "master.ts"
Cohesion: 0.12
Nodes (38): asStr(), blankRow(), DivisionDepartments(), KEY_FIELDS, asNum(), asStr(), ItemChildren(), NAV_META (+30 more)

### Community 82 - "frontend/src/App.tsx"
Cohesion: 0.13
Nodes (26): MetaFormRoute(), MetaListRoute(), useScreen(), getActiveCompCode(), MasterPage, seed(), today(), toMasterConfig() (+18 more)

### Community 83 - "MasterController"
Cohesion: 0.06
Nodes (37): char, hasMore, Label, rows, SaveError, Dictionary, Field, HttpDelete (+29 more)

### Community 84 - "devDependencies"
Cohesion: 0.04
Nodes (47): eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-react-refresh, dependencies, lucide-react, react, react-dom (+39 more)

### Community 85 - "ERPDbContext"
Cohesion: 0.02
Nodes (60): IdentityRole, IPublisher, ModelBuilder, DateTime, FmCurrency, DateTime, FmDepartment, DateTime (+52 more)

### Community 86 - "AiChat"
Cohesion: 0.14
Nodes (14): Call, message, Dictionary, IConfiguration, IHttpClientFactory, ILogger, int, JsonElement (+6 more)

### Community 87 - "MasterPage.tsx"
Cohesion: 0.10
Nodes (39): asStr(), Cell(), emptyForm(), FieldInput(), groupFields(), Lines, MasterForm(), MasterPage() (+31 more)

### Community 88 - "menus.ts"
Cohesion: 0.14
Nodes (33): blank(), MenuEntryForm(), Props, toOptions(), emptyPerm(), MenuManagement(), PERM_FIELDS, PermKey (+25 more)

### Community 89 - "UiDataEngine"
Cohesion: 0.06
Nodes (53): Column, ConditionalWeakTable, P, ParentField, ScreenPlan, CancellationToken, Dictionary, Func (+45 more)

### Community 90 - "getToken"
Cohesion: 0.15
Nodes (20): App(), ProfileDialog(), Props, clearRememberedUser(), getRememberedUser(), setRememberedUser(), api(), b64ToBuf() (+12 more)

### Community 91 - "SalesOrder.tsx"
Cohesion: 0.15
Nodes (30): asStr(), creditLimitOf(), CSV_COLS, csvCell(), htmlEsc(), InlineSoTax(), money(), num() (+22 more)

### Community 92 - "DapperSqlQuery"
Cohesion: 0.11
Nodes (38): InvoiceForm(), ReturnForm(), clearDirty(), entries, registerDirty(), api(), cached(), confirmInvoice() (+30 more)

### Community 93 - "AiAssistant"
Cohesion: 0.26
Nodes (12): CancellationToken, IConfiguration, IHttpClientFactory, ILogger, IReadOnlyList, List, Task, AiAssistant (+4 more)

### Community 94 - ".DeleteAsync"
Cohesion: 0.12
Nodes (22): GenerateRequest, RowRequest, CancellationToken, Dictionary, DynamicParameters, GeneratedRegex, GenFk, HttpDelete (+14 more)

### Community 95 - "frontend/src/components/MainLayout.tsx"
Cohesion: 0.19
Nodes (17): cacheKeyFor(), hrefFor(), MainLayout(), MenuNode, readMenuCache(), writeMenuCache(), basePath(), MenuTabs() (+9 more)

### Community 96 - "MaterialReceiptController"
Cohesion: 0.18
Nodes (16): CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult, lines (+8 more)

### Community 97 - "MasterMcpService"
Cohesion: 0.14
Nodes (20): LayoutOrError, Review, ReviewApplyRequest, SaveTemplateRequest, Sections, Body, CancellationToken, Dictionary (+12 more)

### Community 98 - "ScreenDesigner.tsx"
Cohesion: 0.08
Nodes (30): Add, addRow(), camel(), Change, dropRow(), Edit, FieldsTab(), guessLabel() (+22 more)

### Community 99 - "MaterialReceipt.tsx"
Cohesion: 0.17
Nodes (23): asStr(), MaterialReceipt(), money(), MrvForm(), num(), Opt, today(), fetchLocations() (+15 more)

### Community 100 - "MetadataStore"
Cohesion: 0.11
Nodes (20): DocRow, IServiceScopeFactory, SemaphoreSlim, Snapshot, CancellationToken, DateTime, ILogger, IReadOnlyCollection (+12 more)

### Community 101 - "UserManagement.tsx"
Cohesion: 0.17
Nodes (23): DivOpt, EditTarget, emptyForm(), LocOpt, UserFormModal(), UserManagement(), api(), CompanyOpt (+15 more)

### Community 102 - "ERP.SharedKernel"
Cohesion: 0.10
Nodes (13): ERP.SharedKernel, Branch, Guid, IReadOnlyCollection, List, Company, DateTime, Guid (+5 more)

### Community 103 - "UiScreenDef"
Cohesion: 0.18
Nodes (15): AuthenticatorAssertionRawResponse, AuthenticatorAttestationRawResponse, IFido2, AllowAnonymous, Authorize, HttpDelete, HttpGet, HttpPost (+7 more)

### Community 104 - "companies.ts"
Cohesion: 0.16
Nodes (22): CompanySwitcher(), initials(), Props, asStr(), buildRevenue(), CompanyRevenue(), api(), Company (+14 more)

### Community 105 - "compilerOptions"
Cohesion: 0.08
Nodes (24): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection, moduleResolution (+16 more)

### Community 106 - "Result"
Cohesion: 0.19
Nodes (9): RoleManager, DateTime, Guid, IJwtTokenGenerator, Guid, ERPDbContext, Task, IdentityService (+1 more)

### Community 107 - ".MapResult"
Cohesion: 0.14
Nodes (13): ActionResult, ERP.Application.Companies.Queries.GetCompanyById, ERP.Application.Companies.Commands.CreateCompany, ISender, ApiControllerBase, Guid, HttpGet, HttpPost (+5 more)

### Community 108 - "Node.js"
Cohesion: 0.08
Nodes (23): API documentation, Building Node.js, Collaborator emeriti, Collaborators, Contributing to Node.js, Current and LTS releases, Current project team members, Download (+15 more)

### Community 109 - "WebAuthnController"
Cohesion: 0.10
Nodes (20): ItemSnap, DateTime, Exception, HttpPut, lines, List, net, Queue (+12 more)

### Community 110 - "ERP.Application.Common.Interfaces"
Cohesion: 0.09
Nodes (11): ERP.API.Controllers, ERP.API.Metadata, ERP.Identity, ERP.Persistence.Services, ERP.Infrastructure.Services, ERP.Persistence, ERP.Application.Common.Interfaces, ERP.API.Masters (+3 more)

### Community 111 - "Metadata-Driven UI — Plan"
Cohesion: 0.09
Nodes (22): 10. Phases, 11. Data change vs. code change, after this work, 12. Risks, 13. Decisions needed before Phase 0, 1. What the research found, 2. Design principles, 3. Architecture, 4.1 Authoring tables (+14 more)

### Community 112 - "generate.mjs"
Cohesion: 0.10
Nodes (17): ALIASES, backend, HOOKS, ids, js(), lookupFor(), lookups, masterKeys (+9 more)

### Community 113 - "MCP Integration — How It Works"
Cohesion: 0.09
Nodes (20): 1. ERP‑as‑MCP‑server (`ErpMcpTools`), 2. Oracle developer MCP (`tools/oracle-mcp`), 3. The shared tool surface (used by both #1 and the in‑app chat), Configuration (`.mcp.json`), Configuration reference, File map, `IAiAssistant` — whitelisted reports, `IAiChat` — free‑form chat with *proposed* creates (+12 more)

### Community 114 - "ScreenWizard.tsx"
Cohesion: 0.07
Nodes (47): KIND, ReviewDialog(), SaveTemplateDialog(), TemplatesManager(), Choice, ICONS, NameStep(), ScreenWizard() (+39 more)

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
Cohesion: 0.12
Nodes (13): BExtra, BSection, BSlot, Params, Sql, SqlBatch, BField, DynamicParameters (+5 more)

### Community 119 - "AssistantController"
Cohesion: 0.21
Nodes (15): AddCustCompDivnDto, CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult (+7 more)

### Community 120 - "src/ERP.Infrastructure/DependencyInjection.cs"
Cohesion: 0.19
Nodes (13): CancellationToken, Dictionary, HttpGet, HttpPost, IActionResult, JsonElement, List, Task (+5 more)

### Community 121 - "menuRoutes.ts"
Cohesion: 0.20
Nodes (13): Hit, MenuSearch(), Props, MenuItem, MASTERS, MENU_ROUTES, NAME_ALIASES, nameVariants() (+5 more)

### Community 122 - "UiResolver.cs"
Cohesion: 0.15
Nodes (13): UiMenuLink, ClientAction, ClientField, ClientFlag, ClientList, ClientLookup, ClientMenu, ClientPull (+5 more)

### Community 123 - "UiPublisher"
Cohesion: 0.22
Nodes (10): CancellationToken, DateTime, ILogger, IReadOnlyList, string, Task, ActiveRow, UiPublishedVersion (+2 more)

### Community 124 - "IAuthService"
Cohesion: 0.16
Nodes (16): CancellationToken, DateTime, HttpGet, HttpPost, HttpPut, IActionResult, List, Task (+8 more)

### Community 125 - "ERP.Contracts"
Cohesion: 0.46
Nodes (6): CancellationToken, IReadOnlyList, Task, GetBranchesQuery, GetBranchesQueryHandler, BranchDto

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
Cohesion: 0.20
Nodes (11): Alias, GenColumn, GridSlot, Body, Dictionary, Func, GenFk, HashSet (+3 more)

### Community 131 - "IRequestHandler"
Cohesion: 0.33
Nodes (4): AbstractValidator, CreateBranchCommandValidator, CreateCompanyCommandHandler, CreateCompanyCommandValidator

### Community 132 - "TIDS ERP — MCP Integration"
Cohesion: 0.14
Nodes (13): 1. What it is, 2. Endpoint & URL, 3. Authentication, 4. Tools exposed, 5. Safety model, 6. Connecting a client, 7. Operations checklist, 8. Extending the tool surface (+5 more)

### Community 133 - "Screen Designer — create a screen and put it on a menu"
Cohesion: 0.09
Nodes (22): 10. Quick checklist, 1. Before you start, 2. Create the screen from a template, 2b. Design it visually (tab **Builder**), 2c. Your own templates, 3. Shape the fields (tab **Fields**), 4. Arrange the layout (tab **Layout**), 5. Assign the screen to a menu (tab **Menus**) (+14 more)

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
Cohesion: 0.29
Nodes (6): Description, McpServerTool, CancellationToken, JsonElement, Task, ErpMcpTools

### Community 138 - "admin.ts"
Cohesion: 0.44
Nodes (10): AdminDashboard(), AdminUser, api(), Company, fetchAllMenus(), fetchCompanies(), fetchPermissions(), fetchUsersByCompany() (+2 more)

### Community 139 - "MenuController"
Cohesion: 0.22
Nodes (7): MenuDto, HttpGet, IActionResult, IEnumerable, Task, MenuController, MenuDto

### Community 140 - "api"
Cohesion: 0.14
Nodes (39): FormulaEditor(), TokenInput(), BinOp, describeFormula(), Grid, logicToTokens(), Model, modelFrom() (+31 more)

### Community 141 - "designer.ts"
Cohesion: 0.20
Nodes (11): DateTime, HttpGet, HttpPost, HttpPut, IActionResult, List, Task, DivisionDto (+3 more)

### Community 142 - "MasterDef"
Cohesion: 0.21
Nodes (8): ERP.API.Ai, CancellationToken, IReadOnlyList, ChatReply, ChatTurn, CreatePlan, IAiChat, MissingField

### Community 143 - "ERP.Application.csproj"
Cohesion: 0.18
Nodes (9): AutoMapper (16.1.1), FluentValidation (12.1.1), FluentValidation.DependencyInjectionExtensions (12.1.1), Microsoft.EntityFrameworkCore (10.0.9), net10.0, MediatR (14.1.0), Microsoft.NET.Sdk, net10.0 (+1 more)

### Community 144 - "FavoritesController"
Cohesion: 0.27
Nodes (7): HttpDelete, HttpGet, HttpPost, IActionResult, Task, FavoritesController, PinRequest

### Community 145 - "ControllerBase"
Cohesion: 0.15
Nodes (10): AdmLoginRequest, ControllerBase, MenuController, AllowAnonymous, CancellationToken, HttpPost, IActionResult, Task (+2 more)

### Community 146 - ".Handle"
Cohesion: 0.31
Nodes (7): IRequest, CancellationToken, Guid, Task, CreateCompanyCommand, CreateCompanyCommandHandler, CreateCompanyCommandValidator

### Community 147 - "GetCompanyByIdQueryHandler"
Cohesion: 0.25
Nodes (7): GetBranchesQueryHandler, IRequestHandler, CancellationToken, Task, GetCompanyByIdQuery, GetCompanyByIdQueryHandler, CompanyDto

### Community 148 - "index.mjs"
Cohesion: 0.20
Nodes (4): READ_TOOLS, server, transport, WRITE_TOOL

### Community 149 - ".Where"
Cohesion: 0.25
Nodes (9): bool, object, Action, BField, int, List, string, Review (+1 more)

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
Cohesion: 0.60
Nodes (4): ItemPicker(), Props, ItemHit, searchItems()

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
Cohesion: 0.12
Nodes (9): Entity, IEquatable, IReadOnlyCollection, List, AggregateRoot, DateTime, DomainEvent, IDomainEvent (+1 more)

### Community 163 - "ERP.Infrastructure.csproj"
Cohesion: 0.29
Nodes (6): BCrypt.Net-Next (4.2.0), Microsoft.AspNetCore.Authentication.JwtBearer (10.0.9), Serilog.AspNetCore (10.0.0), net10.0, System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk

### Community 164 - ".AddSalesModule"
Cohesion: 0.05
Nodes (26): ERP.Modules.Sales.Infrastructure, ERP.API.Mcp, ERP.Modules.Purchase.Infrastructure, ERP.Infrastructure.Security, ERP.Application, ERP.Infrastructure, HttpContext, IApplicationBuilder (+18 more)

### Community 165 - ".AddPurchaseModule"
Cohesion: 0.48
Nodes (3): CancellationToken, Task, IAuthService

### Community 166 - "ERP.Persistence.csproj"
Cohesion: 0.33
Nodes (5): Dapper (2.1.79), Oracle.EntityFrameworkCore (10.23.26200), net10.0, Microsoft.AspNetCore.Identity.EntityFrameworkCore (10.0.9), Microsoft.NET.Sdk

### Community 167 - "ERP.Identity.csproj"
Cohesion: 0.33
Nodes (5): Microsoft.IdentityModel.Tokens (8.19.1), net10.0, Microsoft.AspNetCore.Identity.EntityFrameworkCore (10.0.9), System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk

### Community 169 - "SrcPlan"
Cohesion: 0.13
Nodes (10): asNum(), asStr(), CustomerCompanies(), KEY_FIELDS, Nav, NAV_META, NAVS, CustCompDivnRow (+2 more)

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

### Community 180 - "AdmGroupMenu"
Cohesion: 0.33
Nodes (7): HttpGet, HttpPost, IActionResult, List, Task, AdminController, SavePermissionsRequest

### Community 181 - "FmCompany"
Cohesion: 0.21
Nodes (3): CreateBranchCommandHandler, IdentityService, IIdentityService

### Community 182 - "FmDivision"
Cohesion: 0.20
Nodes (14): GuestOnly(), MasterFormRoute(), MasterRoute(), RequireAuth(), RequireSuperAdmin(), clearToken(), decodeJwt(), fetchMyMenus() (+6 more)

### Community 183 - "FmExchangeRate"
Cohesion: 0.05
Nodes (18): DateTime, FmExchangeRate, DateTime, OmCustComp, DateTime, OmCustCompPriceList, DateTime, OmCustGroupType (+10 more)

### Community 184 - "FmMainAccount"
Cohesion: 0.42
Nodes (5): Task, IIdentityService, AuthResponse, Error, Result

### Community 187 - "OmCity"
Cohesion: 0.18
Nodes (10): ERP.Application.Branches.Queries.GetBranches, ERP.Application.Branches.Commands.CreateBranch, ERP.Contracts, HttpGet, HttpPost, IActionResult, Task, BranchController (+2 more)

### Community 191 - "OmCustCreditDiv"
Cohesion: 0.33
Nodes (4): ICustomQueryParameter, IDbCommand, string, OracleClobParameter

### Community 194 - "OmCustPaymentTerm"
Cohesion: 0.33
Nodes (6): ICON_LIBRARY, ICON_NAMES, ICON_RULES, iconForMenu(), MENU_ICONS, resolveIcon()

### Community 197 - "OmItemSubGroup"
Cohesion: 0.67
Nodes (3): ItemUomPicker(), Props, fetchItemUoms()

## Knowledge Gaps
- **821 isolated node(s):** `node`, `ORACLE_USER`, `ORACLE_PASSWORD`, `ORACLE_CONNECT`, `ORACLE_MCP_ALLOW_WRITES` (+816 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **50 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ERPDbContext` connect `ERPDbContext` to `.Success`, `ICurrentUserService`, `CompaniesController`, `findMenus`, `FmExchangeRate`, `FmMainSub`, `FmSubCurr`, `OmCustComp`, `OmCustCompDivn`, `.Ok`, `.NotFound`, `OmSalesmanCompDivn`, `UiDesignerController`, `OmSuppBank`, `OmSuppCategory`, `ERP.Domain.Entities`, `OmTerm`, `MasterController`, `OmUom`, `OtGrHead`, `OmItemType`, `UiDataEngine`, `OtInvoiceTax`, `.DeleteAsync`, `MaterialReceiptController`, `OmSalesman`, `ERP.SharedKernel`, `OmSuppBank`, `OmSuppItem`, `OtCustSaleRetItem`, `WebAuthnController`, `ERP.Application.Common.Interfaces`, `UiController`, `AssistantController`, `UiPublisher`, `IAuthService`?**
  _High betweenness centrality (0.073) - this node is a cross-community bridge._
- **Why does `IApplicationDbContext` connect `ERP.Domain.Entities` to `ERP.SharedKernel`, `UiScreenDef`, `CompaniesController`, `MenusController`, `MenuController`, `designer.ts`, `FavoritesController`, `.Handle`, `GetCompanyByIdQueryHandler`, `AdmGroupMenu`, `ERP.Contracts`, `.Handle`, `AuthService`, `ERPDbContext`, `AiAssistant`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Why does `UiDataEngine` connect `UiDataEngine` to `ERPDbContext`, `UiDesignerController`, `ERP.Application.Common.Interfaces`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **What connects `node`, `ORACLE_USER`, `ORACLE_PASSWORD` to the rest of the system?**
  _821 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `TIDS_ERP_WEB/frontend/src/components/Login.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._
- **Should `Entity` be split into smaller, more focused modules?**
  _Cohesion score 0.06553911205073996 - nodes in this community are weakly interconnected._
- **Should `Node.js Changelog` be split into smaller, more focused modules?**
  _Cohesion score 0.006329113924050633 - nodes in this community are weakly interconnected._