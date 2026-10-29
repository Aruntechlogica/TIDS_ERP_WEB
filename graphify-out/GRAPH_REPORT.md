# Graph Report - great-mcclintock-67bcb3  (2026-10-29)

## Corpus Check
- 333 files · ~453,290 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3425 nodes · 7347 edges · 229 communities (178 shown, 51 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 455 edges (avg confidence: 0.79)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `8f362b3f`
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
- .InsertRowsAsync
- OmCustCreditDiv
- OmCustGroup
- ItemChildren.tsx
- OmCustPaymentTerm
- .AddPersistence
- AdmGroupMenu
- OmItemSubGroup
- OmItemSubType
- FmCompany
- FmDepartment
- FmDivision
- OmReason
- FmMainSub
- OmSalesmanCompDivn
- OmSuppBank
- OmSuppCategory
- OmCustComp
- OmCustCompPriceList
- OmCustCreditDiv
- OmTerm
- OmUom
- OmCustGroupType
- OmCustomer
- OtGrHead
- npm
- npx
- rules/graphify.md
- CLAUDE.md
- corepack
- OmPriceList
- OmSuppBank
- OmSuppItem
- AGENTS.md
- OtGrItem
- OtInvoiceTax
- OmCustPayType

## God Nodes (most connected - your core abstractions)
1. `Node.js Changelog` - 315 edges
2. `ERPDbContext` - 110 edges
3. `ERP.Domain.Entities` - 101 edges
4. `UiDataEngine` - 58 edges
5. `InvoiceController` - 51 edges
6. `ERP.Application.Common.Interfaces` - 47 edges
7. `getToken()` - 44 edges
8. `UiCompiler` - 44 edges
9. `IApplicationDbContext` - 42 edges
10. `UiDesignerController` - 41 edges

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

## Communities (229 total, 51 thin omitted)

### Community 0 - ".Success"
Cohesion: 0.14
Nodes (7): AggregateRoot, AuditableEntity, IMultiTenant, Entity, ERPDbContext, IApplicationDbContext, IdentityDbContext

### Community 1 - "TIDS_ERP_WEB/frontend/src/components/Login.tsx"
Cohesion: 0.10
Nodes (13): [error, setError], handleSubmit(), [loading, setLoading], [password, setPassword], passwordError, [remember, setRemember], [showPass, setShowPass], [success, setSuccess] (+5 more)

### Community 2 - "Branch"
Cohesion: 0.10
Nodes (24): TableInput(), LookupWizard(), Choice, ICONS, NameStep(), ScreenWizard(), STEPS, TablePicker() (+16 more)

### Community 3 - "AuthService"
Cohesion: 0.13
Nodes (7): AdmLoginRequest, AuthController, GeneratePasswordRequest, AuthService, ControllerBase, IAuthService, MenuController

### Community 4 - "AggregateRoot"
Cohesion: 0.17
Nodes (11): Description, IHttpContextAccessor, McpServerTool, CancellationToken, JsonElement, Task, ErpMcpTools, Guid (+3 more)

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
Nodes (31): Fold(), Group(), Segment(), TextIn(), Toggle(), DepRow, FillAdder(), FillRow (+23 more)

### Community 13 - "TIDS_ERP_WEB/frontend/src/components/Dashboard.tsx"
Cohesion: 0.50
Nodes (3): data, Icon, stats

### Community 70 - "Node.js Changelog"
Cohesion: 0.01
Nodes (315): 2009.06.11, Version 0.0.3, 2009.06.13, Version 0.0.4, 2009.06.18, Version 0.0.5, 2009.06.24, Version 0.0.6, 2009.06.30, Version 0.1.0, 2009.07.27, Version 0.1.1, 2009.08.01, Version 0.1.2, 2009.08.06, Version 0.1.3 (+307 more)

### Community 71 - ".Ok"
Cohesion: 0.12
Nodes (21): CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, IActionResult, lines, net (+13 more)

### Community 72 - "UiDesignerController"
Cohesion: 0.12
Nodes (18): Alias, BExtra, BSection, BSlot, GenColumn, GridSlot, SqlBatch, BField (+10 more)

### Community 73 - "MenusController"
Cohesion: 0.15
Nodes (15): Authorize, HttpGet, HttpPost, HttpPut, IActionResult, List, string, Task (+7 more)

### Community 74 - ".NotFound"
Cohesion: 0.14
Nodes (21): CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult, lines (+13 more)

### Community 75 - "UiCompiler"
Cohesion: 0.12
Nodes (16): IReadOnlyDictionary, long, string, ActionRow, ColumnRow, FieldRow, IndexLeadRow, LookupRow (+8 more)

### Community 76 - "SalesInvoice.tsx"
Cohesion: 0.10
Nodes (43): InvoiceForm(), SalesOrderForm(), ReturnForm(), clearDirty(), entries, registerDirty(), addCustomerCompanyDivision(), api() (+35 more)

### Community 77 - "UiDesignerController"
Cohesion: 0.26
Nodes (12): CancellationToken, IConfiguration, IHttpClientFactory, ILogger, IReadOnlyList, List, Task, AiAssistant (+4 more)

### Community 78 - "SalesReturn.tsx"
Cohesion: 0.08
Nodes (47): asStr(), csvCell(), DATE_PRESETS, DateFilterModal(), DatePreset, dateRangeFor(), emptyHeader(), formatPrettyDate() (+39 more)

### Community 79 - "UiFieldError"
Cohesion: 0.07
Nodes (46): Fields, Action, Func, GeneratedRegex, HashSet, IDictionary, IEnumerable, IReadOnlyDictionary (+38 more)

### Community 80 - "ERP.Domain.Entities"
Cohesion: 0.04
Nodes (37): ERP.Domain.Entities, DbSet, IApplicationDbContext, AdmClient, AdmClientMenu, AdmCompanyMenu, AdmGroup, DateTime (+29 more)

### Community 81 - "master.ts"
Cohesion: 0.12
Nodes (35): asStr(), blankRow(), DivisionDepartments(), KEY_FIELDS, asNum(), asStr(), ItemChildren(), NAV_META (+27 more)

### Community 82 - "frontend/src/App.tsx"
Cohesion: 0.14
Nodes (25): MetaFormRoute(), MetaListRoute(), useScreen(), getUserId(), getActiveCompCode(), seed(), today(), toMasterConfig() (+17 more)

### Community 83 - "MasterController"
Cohesion: 0.11
Nodes (24): char, hasMore, Label, rows, SaveError, Dictionary, Field, HttpDelete (+16 more)

### Community 84 - "devDependencies"
Cohesion: 0.04
Nodes (47): eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-react-refresh, dependencies, lucide-react, react, react-dom (+39 more)

### Community 85 - "ERPDbContext"
Cohesion: 0.02
Nodes (58): IdentityRole, IPublisher, ModelBuilder, DateTime, FmCurrency, DateTime, FmMainAccount, DateTime (+50 more)

### Community 86 - "AiChat"
Cohesion: 0.10
Nodes (21): Call, message, CancellationToken, Dictionary, IConfiguration, IHttpClientFactory, ILogger, int (+13 more)

### Community 87 - "MasterPage.tsx"
Cohesion: 0.20
Nodes (18): asStr(), Cell(), emptyForm(), FieldInput(), groupFields(), Lines, MasterForm(), MasterPage() (+10 more)

### Community 88 - "menus.ts"
Cohesion: 0.14
Nodes (34): blank(), MenuEntryForm(), Props, toOptions(), emptyPerm(), MenuManagement(), PERM_FIELDS, PermKey (+26 more)

### Community 89 - "UiDataEngine"
Cohesion: 0.14
Nodes (16): ConditionalWeakTable, Dictionary, Error, Func, IMemoryCache, int, JsonElement, long (+8 more)

### Community 90 - "getToken"
Cohesion: 0.15
Nodes (20): App(), ProfileDialog(), Props, clearRememberedUser(), getRememberedUser(), setRememberedUser(), api(), b64ToBuf() (+12 more)

### Community 91 - "SalesOrder.tsx"
Cohesion: 0.13
Nodes (28): asStr(), creditLimitOf(), CSV_COLS, csvCell(), htmlEsc(), InlineSoTax(), money(), num() (+20 more)

### Community 92 - "DapperSqlQuery"
Cohesion: 0.17
Nodes (17): Add, B, BehavioursTab(), byColumn(), colOpts(), Ctx, Edit, fieldOpts() (+9 more)

### Community 93 - "AiAssistant"
Cohesion: 0.18
Nodes (12): P, Action, CancellationToken, DynamicParameters, IDictionary, IEnumerable, IReadOnlyList, List (+4 more)

### Community 94 - ".DeleteAsync"
Cohesion: 0.11
Nodes (23): GenerateRequest, RowRequest, CancellationToken, Dictionary, DynamicParameters, GeneratedRegex, GenFk, HttpDelete (+15 more)

### Community 95 - "frontend/src/components/MainLayout.tsx"
Cohesion: 0.13
Nodes (23): cacheKeyFor(), hrefFor(), MainLayout(), MenuNode, readMenuCache(), writeMenuCache(), basePath(), MenuTabs() (+15 more)

### Community 96 - "MaterialReceiptController"
Cohesion: 0.18
Nodes (16): CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult, lines (+8 more)

### Community 97 - "MasterMcpService"
Cohesion: 0.13
Nodes (21): LayoutOrError, Review, ReviewApplyRequest, SaveTemplateRequest, Sections, Body, CancellationToken, Dictionary (+13 more)

### Community 98 - "ScreenDesigner.tsx"
Cohesion: 0.07
Nodes (33): Preview(), Add, addRow(), camel(), Change, dropRow(), Edit, FieldsTab() (+25 more)

### Community 99 - "MaterialReceipt.tsx"
Cohesion: 0.19
Nodes (21): asStr(), MaterialReceipt(), money(), MrvForm(), num(), Opt, today(), fetchLocations() (+13 more)

### Community 100 - "MetadataStore"
Cohesion: 0.11
Nodes (20): DocRow, IServiceScopeFactory, SemaphoreSlim, Snapshot, CancellationToken, DateTime, ILogger, IReadOnlyCollection (+12 more)

### Community 101 - "UserManagement.tsx"
Cohesion: 0.17
Nodes (23): DivOpt, EditTarget, emptyForm(), LocOpt, UserFormModal(), UserManagement(), api(), CompanyOpt (+15 more)

### Community 102 - "ERP.SharedKernel"
Cohesion: 0.10
Nodes (13): Guid, Branch, Guid, IReadOnlyCollection, List, Company, DateTime, Guid (+5 more)

### Community 103 - "UiScreenDef"
Cohesion: 0.16
Nodes (17): AuthenticatorAssertionRawResponse, AuthenticatorAttestationRawResponse, IFido2, AllowAnonymous, Authorize, HttpDelete, HttpGet, HttpPost (+9 more)

### Community 104 - "companies.ts"
Cohesion: 0.16
Nodes (22): CompanySwitcher(), initials(), Props, asStr(), buildRevenue(), CompanyRevenue(), api(), Company (+14 more)

### Community 105 - "compilerOptions"
Cohesion: 0.08
Nodes (24): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection, moduleResolution (+16 more)

### Community 106 - "Result"
Cohesion: 0.21
Nodes (8): RoleManager, DateTime, Guid, IJwtTokenGenerator, ERPDbContext, Task, IdentityService, UserManager

### Community 107 - ".MapResult"
Cohesion: 0.18
Nodes (14): ERP.API.Ai, CancellationToken, Dictionary, HttpGet, HttpPost, IActionResult, JsonElement, List (+6 more)

### Community 108 - "Node.js"
Cohesion: 0.08
Nodes (23): API documentation, Building Node.js, Collaborator emeriti, Collaborators, Contributing to Node.js, Current and LTS releases, Current project team members, Download (+15 more)

### Community 109 - "WebAuthnController"
Cohesion: 0.16
Nodes (21): SourceRow, Dictionary, HashSet, SrcBuild, IReadOnlyDictionary, IReadOnlyList, JsonElement, LocalText (+13 more)

### Community 110 - "ERP.Application.Common.Interfaces"
Cohesion: 0.08
Nodes (16): ERP.API.Controllers, ERP.API.Metadata, ERP.Identity, ERP.Persistence.Services, ERP.Application.Companies.Queries.GetCompanyById, ERP.Persistence, ERP.Application.Common.Interfaces, ERP.Application.Companies.Commands.CreateCompany (+8 more)

### Community 111 - "Metadata-Driven UI — Plan"
Cohesion: 0.09
Nodes (22): 10. Phases, 11. Data change vs. code change, after this work, 12. Risks, 13. Decisions needed before Phase 0, 1. What the research found, 2. Design principles, 3. Architecture, 4.1 Authoring tables (+14 more)

### Community 112 - "generate.mjs"
Cohesion: 0.09
Nodes (18): SearchableSelect(), ALIASES, backend, HOOKS, ids, js(), lookupFor(), lookups (+10 more)

### Community 113 - "MCP Integration — How It Works"
Cohesion: 0.09
Nodes (20): 1. ERP‑as‑MCP‑server (`ErpMcpTools`), 2. Oracle developer MCP (`tools/oracle-mcp`), 3. The shared tool surface (used by both #1 and the in‑app chat), Configuration (`.mcp.json`), Configuration reference, File map, `IAiAssistant` — whitelisted reports, `IAiChat` — free‑form chat with *proposed* creates (+12 more)

### Community 114 - "ScreenWizard.tsx"
Cohesion: 0.12
Nodes (28): KIND, ReviewDialog(), SaveTemplateDialog(), TemplatesManager(), HistoryTab(), api(), getMaster(), listMasterPage() (+20 more)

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
Cohesion: 0.19
Nodes (14): CancellationToken, DateTime, HttpGet, HttpPost, HttpPut, IActionResult, List, Task (+6 more)

### Community 119 - "AssistantController"
Cohesion: 0.21
Nodes (15): AddCustCompDivnDto, CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult (+7 more)

### Community 120 - "src/ERP.Infrastructure/DependencyInjection.cs"
Cohesion: 0.15
Nodes (12): ItemSnap, Exception, HttpPut, List, DivisionOpt, EligibleCustomer, InvoiceDto, InvoiceItemDto (+4 more)

### Community 121 - "menuRoutes.ts"
Cohesion: 0.12
Nodes (31): asStr(), creditLimitOf(), CSV_COLS, csvCell(), DATE_PRESETS, DateFilterModal(), DatePreset, dateRangeFor() (+23 more)

### Community 122 - "UiResolver.cs"
Cohesion: 0.15
Nodes (13): UiMenuLink, ClientAction, ClientField, ClientFlag, ClientList, ClientLookup, ClientMenu, ClientPull (+5 more)

### Community 123 - "UiPublisher"
Cohesion: 0.23
Nodes (10): CancellationToken, DateTime, ILogger, IReadOnlyList, string, Task, ActiveRow, UiPublishedVersion (+2 more)

### Community 124 - "IAuthService"
Cohesion: 0.07
Nodes (32): CommandDefinition, IDbConnection, IDbTransaction, CancellationToken, HttpGet, IActionResult, IWebHostEnvironment, string (+24 more)

### Community 125 - "ERP.Contracts"
Cohesion: 0.18
Nodes (10): CreateBranchCommandHandler, GetBranchesQueryHandler, GetCompanyByIdQueryHandler, IRequestHandler, CancellationToken, IReadOnlyList, Task, GetBranchesQuery (+2 more)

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
Cohesion: 0.28
Nodes (11): CancellationToken, Dictionary, Func, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult (+3 more)

### Community 131 - "IRequestHandler"
Cohesion: 0.18
Nodes (4): CreateCompanyCommandHandler, IdentityService, IIdentityService, Result

### Community 132 - "TIDS ERP — MCP Integration"
Cohesion: 0.14
Nodes (13): 1. What it is, 2. Endpoint & URL, 3. Authentication, 4. Tools exposed, 5. Safety model, 6. Connecting a client, 7. Operations checklist, 8. Extending the tool surface (+5 more)

### Community 133 - "Screen Designer — create a screen and put it on a menu"
Cohesion: 0.07
Nodes (26): 10. Quick checklist, 1. Before you start, 2. Create the screen from a template, 2b. Design it visually (tab **Builder**), 2c. Buttons on a record (tab **Buttons**), 2d. What the screen does on save (tab **Behaviours**), 2e. Your own templates, 3. Shape the fields (tab **Fields**) (+18 more)

### Community 134 - "dashboard.ts"
Cohesion: 0.17
Nodes (11): Dashboard(), DashboardCharts, DIST_COLORS, pct(), api(), DashboardSummary, DistributionSlice, fetchDashboard() (+3 more)

### Community 135 - "ICurrentUserService"
Cohesion: 0.33
Nodes (5): CancellationToken, HttpGet, IActionResult, Task, DashboardController

### Community 136 - "CompaniesController"
Cohesion: 0.36
Nodes (7): CancellationToken, HttpGet, HttpPost, IActionResult, Task, CompaniesController, SelectCompanyRequest

### Community 137 - ".Eval"
Cohesion: 0.14
Nodes (12): Dictionary, IReadOnlyList, JsonElement, List, ok, PropertyInfo, result, Task (+4 more)

### Community 138 - "admin.ts"
Cohesion: 0.44
Nodes (10): AdminDashboard(), AdminUser, api(), Company, fetchAllMenus(), fetchCompanies(), fetchPermissions(), fetchUsersByCompany() (+2 more)

### Community 139 - "MenuController"
Cohesion: 0.22
Nodes (7): MenuDto, HttpGet, IActionResult, IEnumerable, Task, MenuController, MenuDto

### Community 140 - "api"
Cohesion: 0.13
Nodes (41): ActionCard(), FormulaEditor(), TokenInput(), BinOp, describeFormula(), formulaInputs(), Grid, logicToTokens() (+33 more)

### Community 141 - "designer.ts"
Cohesion: 0.11
Nodes (26): BPlan, JsonNode, KeyValuePair, CancellationToken, ConcurrentDictionary, Func, GeneratedRegex, HttpGet (+18 more)

### Community 142 - "MasterDef"
Cohesion: 0.25
Nodes (6): ERP.Infrastructure.Security, DateTime, Guid, string, JwtSettings, JwtTokenGenerator

### Community 143 - "ERP.Application.csproj"
Cohesion: 0.18
Nodes (9): AutoMapper (16.1.1), FluentValidation (12.1.1), FluentValidation.DependencyInjectionExtensions (12.1.1), Microsoft.EntityFrameworkCore (10.0.9), net10.0, MediatR (14.1.0), Microsoft.NET.Sdk, net10.0 (+1 more)

### Community 144 - "FavoritesController"
Cohesion: 0.27
Nodes (7): HttpDelete, HttpGet, HttpPost, IActionResult, Task, FavoritesController, PinRequest

### Community 145 - "ControllerBase"
Cohesion: 0.20
Nodes (17): asStr(), csvCell(), depField(), fmt(), MetaGrid(), minWidth(), num(), NUMERIC (+9 more)

### Community 146 - ".Handle"
Cohesion: 0.20
Nodes (10): AbstractValidator, CreateBranchCommandValidator, CreateCompanyCommandValidator, CreateBranchCommandValidator, CancellationToken, Guid, Task, CreateCompanyCommand (+2 more)

### Community 147 - "GetCompanyByIdQueryHandler"
Cohesion: 0.25
Nodes (7): Params, Sql, DynamicParameters, int, IReadOnlyDictionary, SqlBatch, StringBuilder

### Community 148 - "index.mjs"
Cohesion: 0.20
Nodes (4): READ_TOOLS, server, transport, WRITE_TOOL

### Community 149 - ".Where"
Cohesion: 0.25
Nodes (9): bool, object, Action, BField, int, List, string, Review (+1 more)

### Community 150 - "AuthService"
Cohesion: 0.35
Nodes (6): HttpGet, HttpPut, IActionResult, Task, GroupDto, UsersController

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
Cohesion: 0.12
Nodes (14): CancellationToken, ConcurrentDictionary, Dictionary, IReadOnlyCollection, string, Task, TimeSpan, ColumnRow (+6 more)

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
Cohesion: 0.32
Nodes (5): DateTime, HttpPost, List, DivisionDto, SaveUserRequest

### Community 162 - "McpApiKeyMiddleware"
Cohesion: 0.12
Nodes (9): Entity, IEquatable, IReadOnlyCollection, List, AggregateRoot, DateTime, DomainEvent, IDomainEvent (+1 more)

### Community 163 - "ERP.Infrastructure.csproj"
Cohesion: 0.29
Nodes (6): BCrypt.Net-Next (4.2.0), Microsoft.AspNetCore.Authentication.JwtBearer (10.0.9), Serilog.AspNetCore (10.0.0), net10.0, System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk

### Community 164 - ".AddSalesModule"
Cohesion: 0.07
Nodes (17): ERP.Modules.Sales.Infrastructure, ERP.API.Mcp, ERP.Modules.Purchase.Infrastructure, ERP.Infrastructure.Services, ERP.Application, ERP.Infrastructure, IServiceCollection, DependencyInjection (+9 more)

### Community 165 - ".AddPurchaseModule"
Cohesion: 0.17
Nodes (11): AdmLoginRequest, AllowAnonymous, CancellationToken, HttpPost, IActionResult, Task, AdmLoginRequest, AuthController (+3 more)

### Community 166 - "ERP.Persistence.csproj"
Cohesion: 0.33
Nodes (5): Dapper (2.1.79), Oracle.EntityFrameworkCore (10.23.26200), net10.0, Microsoft.AspNetCore.Identity.EntityFrameworkCore (10.0.9), Microsoft.NET.Sdk

### Community 167 - "ERP.Identity.csproj"
Cohesion: 0.33
Nodes (5): Microsoft.IdentityModel.Tokens (8.19.1), net10.0, Microsoft.AspNetCore.Identity.EntityFrameworkCore (10.0.9), System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk

### Community 169 - "SrcPlan"
Cohesion: 0.20
Nodes (11): ActionsTab(), Add, Edit, KINDS, PERMS, ProcEditor(), Remove, SOURCES (+3 more)

### Community 170 - "ERP.Application"
Cohesion: 0.36
Nodes (4): Func, IReadOnlySet, JsonElement, UiLogic

### Community 171 - ".AddUiMetadata"
Cohesion: 0.40
Nodes (3): IConfiguration, IServiceCollection, MetadataServiceCollectionExtensions

### Community 172 - "src/ERP.Contracts/AuthContracts.cs"
Cohesion: 0.20
Nodes (13): Hit, MenuSearch(), Props, MenuItem, MASTERS, MENU_ROUTES, NAME_ALIASES, nameVariants() (+5 more)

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
Cohesion: 0.44
Nodes (3): Issues, IReadOnlySet, JsonElement

### Community 182 - "FmDivision"
Cohesion: 0.12
Nodes (20): GuestOnly(), MasterFormRoute(), MasterRoute(), MaterialReceipt, MenuManagement, RequireAuth(), RequireSuperAdmin(), SalesInvoice (+12 more)

### Community 183 - "FmExchangeRate"
Cohesion: 0.05
Nodes (18): DateTime, FmDepartment, DateTime, FmExchangeRate, DateTime, OmCity, DateTime, OmItemType (+10 more)

### Community 184 - "FmMainAccount"
Cohesion: 0.36
Nodes (3): CancellationToken, Task, SrcBuild

### Community 185 - "FmMainSub"
Cohesion: 0.36
Nodes (3): Func, GeneratedRegex, Regex

### Community 186 - "FmSubCurr"
Cohesion: 0.25
Nodes (3): List, Issues, UiCompileResult

### Community 187 - "OmCity"
Cohesion: 0.11
Nodes (18): ActionResult, ISender, ApiControllerBase, HttpGet, HttpPost, IActionResult, Task, BranchController (+10 more)

### Community 188 - "OmCustComp"
Cohesion: 0.38
Nodes (4): HttpContext, IApplicationBuilder, string, McpApiKeyMiddleware

### Community 190 - ".InsertRowsAsync"
Cohesion: 0.24
Nodes (6): Column, ParentField, GeneratedRegex, IReadOnlyDictionary, Regex, SrcPlan

### Community 191 - "OmCustCreditDiv"
Cohesion: 0.33
Nodes (4): ICustomQueryParameter, IDbCommand, string, OracleClobParameter

### Community 192 - "OmCustGroup"
Cohesion: 0.12
Nodes (6): ApplicationUser, AuditableEntity, Branch, Company, IdentityUser, IMultiTenant

### Community 194 - "OmCustPaymentTerm"
Cohesion: 0.62
Nodes (5): AskErp(), api(), askErp(), AskResult, fetchSuggestions()

### Community 195 - ".AddPersistence"
Cohesion: 0.22
Nodes (13): IRequest, CancellationToken, Guid, Task, CreateBranchCommand, CreateBranchCommandHandler, CancellationToken, Task (+5 more)

### Community 196 - "AdmGroupMenu"
Cohesion: 0.33
Nodes (4): JavaScriptEncoder, JsonSerializerOptions, JsonElement, UiJson

### Community 197 - "OmItemSubGroup"
Cohesion: 0.67
Nodes (3): ItemUomPicker(), Props, fetchItemUoms()

### Community 198 - "OmItemSubType"
Cohesion: 0.25
Nodes (7): Task, IIdentityService, AuthResponse, LoginRequest, RefreshTokenRequest, RegisterRequest, UserDto

### Community 201 - "FmDivision"
Cohesion: 0.31
Nodes (8): asNum(), asStr(), CustomerCompanies(), KEY_FIELDS, Nav, NAV_META, NAVS, deleteCustomerCompanyDivision()

### Community 208 - "OmCustCompPriceList"
Cohesion: 0.25
Nodes (7): FieldType, LookupOption, MasterColumnConfig, MasterConfig, MasterExtraProps, MasterFieldConfig, PANELS

### Community 211 - "OmUom"
Cohesion: 0.42
Nodes (4): CancellationToken, IConfiguration, Task, AuthService

## Knowledge Gaps
- **851 isolated node(s):** `node`, `ORACLE_USER`, `ORACLE_PASSWORD`, `ORACLE_CONNECT`, `ORACLE_MCP_ALLOW_WRITES` (+846 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **51 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ERPDbContext` connect `ERPDbContext` to `.Success`, `AggregateRoot`, `ICurrentUserService`, `CompaniesController`, `.Eval`, `findMenus`, `FmExchangeRate`, `OmCustCompDivn`, `ItemChildren.tsx`, `.Ok`, `.NotFound`, `OmReason`, `OmSalesmanCompDivn`, `OmSuppBank`, `OmSuppCategory`, `OmCustComp`, `ERP.Domain.Entities`, `OmCustCreditDiv`, `FmMainSub`, `MasterController`, `OmCustGroupType`, `OmCustomer`, `OmTerm`, `OtGrHead`, `UiDataEngine`, `.DeleteAsync`, `MaterialReceiptController`, `ERP.SharedKernel`, `OmPriceList`, `OmSuppItem`, `ERP.Application.Common.Interfaces`, `OtGrItem`, `OtInvoiceTax`, `UiController`, `OmCustPayType`, `.Run`, `AssistantController`, `src/ERP.Infrastructure/DependencyInjection.cs`, `UiPublisher`, `IAuthService`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **Why does `ERP.Application.Common.Interfaces` connect `ERP.Application.Common.Interfaces` to `AggregateRoot`, `MasterDef`, `.Handle`, `.Handle`, `assistant.ts`, `.AddSalesModule`, `.AddPurchaseModule`, `FmSubCurr`, `MenusController`, `.NotFound`, `UiDesignerController`, `UiFieldError`, `ERP.Domain.Entities`, `AiAssistant`, `MetadataStore`, `UiScreenDef`, `Result`, `.MapResult`, `.Run`, `src/ERP.Infrastructure/DependencyInjection.cs`, `IAuthService`?**
  _High betweenness centrality (0.037) - this node is a cross-community bridge._
- **Why does `ERP.Domain.Entities` connect `ERP.Domain.Entities` to `.Handle`, `assistant.ts`, `.AddSalesModule`, `findMenus`, `FmExchangeRate`, `OmCustCompDivn`, `ItemChildren.tsx`, `MenusController`, `.NotFound`, `OmReason`, `OmSalesmanCompDivn`, `OmSuppBank`, `OmSuppCategory`, `OmCustComp`, `FmMainSub`, `OmCustCreditDiv`, `OmTerm`, `MasterController`, `OmCustGroupType`, `ERPDbContext`, `OmCustomer`, `OtGrHead`, `ERP.SharedKernel`, `UiScreenDef`, `OmPriceList`, `OmSuppItem`, `ERP.Application.Common.Interfaces`, `OtGrItem`, `OtInvoiceTax`, `OmCustPayType`, `.Run`, `src/ERP.Infrastructure/DependencyInjection.cs`?**
  _High betweenness centrality (0.017) - this node is a cross-community bridge._
- **What connects `node`, `ORACLE_USER`, `ORACLE_PASSWORD` to the rest of the system?**
  _851 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `.Success` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
- **Should `TIDS_ERP_WEB/frontend/src/components/Login.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._
- **Should `Branch` be split into smaller, more focused modules?**
  _Cohesion score 0.09852216748768473 - nodes in this community are weakly interconnected._