# Graph Report - new-session-e1f8f9  (2026-11-06)

## Corpus Check
- 376 files · ~500,925 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3854 nodes · 8414 edges · 232 communities (181 shown, 51 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 486 edges (avg confidence: 0.79)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `919728ae`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- AggregateRoot
- TIDS_ERP_WEB/frontend/src/components/Login.tsx
- lookup.tsx
- AuthService
- .BuildReviewAsync
- .MapResult
- DependencyInjection
- AdminController
- TIDS_ERP_WEB/frontend/src/components/AdminDashboard.tsx
- TIDS_ERP_WEB/frontend/src/components/MainLayout.tsx
- IIdentityService
- ScreenBuilder.tsx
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
- .FindPart
- MenusController
- CompaniesController
- .SaveChangesAsync
- SalesInvoice.tsx
- AiAssistant
- SalesReturn.tsx
- UiHookContext
- ERP.Domain.Entities
- master.ts
- adapter.ts
- MasterController
- devDependencies
- ERPDbContext
- AiChat
- MasterPage.tsx
- menus.ts
- UiDataEngine
- auth.ts
- SalesOrder.tsx
- behaviours.tsx
- .SaveAsync
- UiDesignerController
- frontend/src/components/MainLayout.tsx
- .NotFound
- UiDesignerController
- ScreenDesigner.tsx
- MaterialReceipt.tsx
- MetadataStore
- UserManagement.tsx
- ERP.SharedKernel
- WebAuthnController
- companies.ts
- compilerOptions
- .RegisterAsync
- AssistantController
- Node.js
- UiScreenDef
- ERP.Application.Common.Interfaces
- Metadata-Driven UI — Plan
- generate.mjs
- MCP Integration — How It Works
- designer.ts
- compilerOptions
- UiController
- chat.ts
- MasterDef
- GetCompanyByIdQueryHandler
- OtInvoiceHead
- Result
- UiResolver.cs
- UiPublisher
- DapperSqlQuery
- GetBranchesQueryHandler
- http
- Part 2 — Config-driven Master Screens (built this session)
- oracle-mcp/package.json
- UiResolver
- .Run
- .Success
- TIDS ERP — MCP Integration
- Screen Designer — create a screen and put it on a menu
- .Create
- ISqlQuery
- AuthService
- MasterMcpService
- admin.ts
- MenuController
- ruleLogic.ts
- UiDesignerController
- src/ERP.Infrastructure/DependencyInjection.cs
- ERP.Application.csproj
- FavoritesController
- MetaGrid.tsx
- .Handle
- .Add
- index.mjs
- ReviewChange
- ControllerBase
- ERP.slnx
- ERP.Modules.Sales.Application.csproj
- extract-registry.mjs
- ERP.Domain.csproj
- ItemPicker.tsx
- ERP.API.csproj
- ERPDbContext
- MetadataPoller
- strip_identity_column.py
- tids-oracle
- Company
- Entity
- ERP.Infrastructure.csproj
- .Ident
- IAuthService
- ERP.Persistence.csproj
- ERP.Identity.csproj
- ValueObject
- actions.tsx
- .Eval
- .AddUiMetadata
- Result
- ERP.Modules.Purchase.Infrastructure.csproj
- ERP.Modules.Sales.Infrastructure.csproj
- OmUom
- Workflow: graphify
- React + TypeScript + Vite
- frontend/src/vite-env.d.ts
- tsconfig.json
- ICurrentUserService
- UiCompiler
- getToken
- OtInvoiceItem
- AdmGroupMenu
- FmCompany
- FmDivision
- .MapResult
- src/ERP.API/Program.cs
- FmExchangeRate
- SrcPlan
- OracleClobParameter
- Branch
- FmSubCurr
- OmCity
- .Handle
- OmCustComp
- OmCustCompDivn
- ERP.Contracts
- .OracleError
- FmMainAccount
- CustomerCompanies.tsx
- OmCustGroup
- OmCustCompPriceList
- OmCustCreditDiv
- OmItemGroupDivision
- OmItemSubType
- OtGrItem
- ItemChildren.tsx
- OmSuppCategory
- OmSuppTerm
- OmTerm
- OmCustomer
- OtCustSaleRetItem
- FmCurrency
- FmDepartment
- FmExchangeRate
- FmMainAccount
- FmSubAccount
- OmSuppTerm
- npm
- npx
- rules/graphify.md
- CLAUDE.md
- corepack
- OmTerm
- OmUom
- OtCustSaleRetHead
- OtGrHead
- OmReason

## God Nodes (most connected - your core abstractions)
1. `Node.js Changelog` - 315 edges
2. `ERPDbContext` - 110 edges
3. `ERP.Domain.Entities` - 101 edges
4. `UiDataEngine` - 65 edges
5. `InvoiceController` - 51 edges
6. `UiCompiler` - 51 edges
7. `ERP.Application.Common.Interfaces` - 49 edges
8. `getToken()` - 44 edges
9. `IApplicationDbContext` - 42 edges
10. `UiDesignerController` - 41 edges

## Surprising Connections (you probably didn't know these)
- `CompanySwitcher()` --indirect_call--> `q()`  [INFERRED]
  frontend/src/components/CompanySwitcher.tsx → tools/ui-import/generate.mjs
- `MasterForm()` --indirect_call--> `q()`  [INFERRED]
  frontend/src/components/MasterPage.tsx → tools/ui-import/generate.mjs
- `MenuSearch()` --indirect_call--> `q()`  [INFERRED]
  frontend/src/components/MenuSearch.tsx → tools/ui-import/generate.mjs
- `SalesReturn()` --indirect_call--> `q()`  [INFERRED]
  frontend/src/components/SalesReturn.tsx → tools/ui-import/generate.mjs
- `ItemPullModal()` --indirect_call--> `q()`  [INFERRED]
  frontend/src/components/SalesReturn.tsx → tools/ui-import/generate.mjs

## Import Cycles
- None detected.

## Communities (232 total, 51 thin omitted)

### Community 0 - "AggregateRoot"
Cohesion: 0.14
Nodes (7): AggregateRoot, AuditableEntity, IMultiTenant, Entity, ERPDbContext, IApplicationDbContext, IdentityDbContext

### Community 1 - "TIDS_ERP_WEB/frontend/src/components/Login.tsx"
Cohesion: 0.10
Nodes (13): [error, setError], handleSubmit(), [loading, setLoading], [password, setPassword], passwordError, [remember, setRemember], [showPass, setShowPass], [success, setSuccess] (+5 more)

### Community 2 - "lookup.tsx"
Cohesion: 0.08
Nodes (35): DepRow, DISPLAYS, FillAdder(), FillRow, Filter, FilterEntry, LookupLinks(), LookupWizard() (+27 more)

### Community 3 - "AuthService"
Cohesion: 0.20
Nodes (5): AdmLoginRequest, AuthController, GeneratePasswordRequest, AuthService, IAuthService

### Community 4 - ".BuildReviewAsync"
Cohesion: 0.27
Nodes (7): Sections, IEnumerable, KeyValuePair, Dictionary, JsonArray, JsonObject, TplRow

### Community 5 - ".MapResult"
Cohesion: 0.21
Nodes (4): ApiControllerBase, ApiControllerBase, BranchController, CompanyController

### Community 8 - "TIDS_ERP_WEB/frontend/src/components/AdminDashboard.tsx"
Cohesion: 0.25
Nodes (6): [activeTab, setActiveTab], allMenus, [assignedMenus, setAssignedMenus], hierarchy, isAssigned, [selectedId, setSelectedId]

### Community 9 - "TIDS_ERP_WEB/frontend/src/components/MainLayout.tsx"
Cohesion: 0.33
Nodes (5): Icon, isActive, location, navigation, [sidebarOpen, setSidebarOpen]

### Community 11 - "ScreenBuilder.tsx"
Cohesion: 0.09
Nodes (26): Fold(), Group(), Segment(), TextIn(), Toggle(), formulaInputs(), guessLabel(), Add (+18 more)

### Community 13 - "TIDS_ERP_WEB/frontend/src/components/Dashboard.tsx"
Cohesion: 0.50
Nodes (3): data, Icon, stats

### Community 70 - "Node.js Changelog"
Cohesion: 0.01
Nodes (315): 2009.06.11, Version 0.0.3, 2009.06.13, Version 0.0.4, 2009.06.18, Version 0.0.5, 2009.06.24, Version 0.0.6, 2009.06.30, Version 0.1.0, 2009.07.27, Version 0.1.1, 2009.08.01, Version 0.1.2, 2009.08.06, Version 0.1.3 (+307 more)

### Community 71 - ".Ok"
Cohesion: 0.10
Nodes (28): ItemSnap, CancellationToken, DateTime, Exception, HttpDelete, HttpGet, HttpPost, HttpPut (+20 more)

### Community 72 - ".FindPart"
Cohesion: 0.13
Nodes (20): Deps, FkInfo, Id, LookupTestRequest, Param, CancellationToken, Column, Dictionary (+12 more)

### Community 73 - "MenusController"
Cohesion: 0.14
Nodes (16): Authorize, HttpGet, HttpPost, HttpPut, IActionResult, List, string, Task (+8 more)

### Community 74 - "CompaniesController"
Cohesion: 0.36
Nodes (7): CancellationToken, HttpGet, HttpPost, IActionResult, Task, CompaniesController, SelectCompanyRequest

### Community 75 - ".SaveChangesAsync"
Cohesion: 0.09
Nodes (21): 1. Where we are, 2. How each module is done, 3. Foundations: engine work that unblocks whole modules, 4. The waves: module by module, 5. Decisions needed, 6. Risks, 7. Tracking, Appendix A — Legacy forms with no metadata screen yet (+13 more)

### Community 76 - "SalesInvoice.tsx"
Cohesion: 0.07
Nodes (74): asStr(), creditLimitOf(), CSV_COLS, csvCell(), DATE_PRESETS, DateFilterModal(), DatePreset, dateRangeFor() (+66 more)

### Community 77 - "AiAssistant"
Cohesion: 0.26
Nodes (12): CancellationToken, IConfiguration, IHttpClientFactory, ILogger, IReadOnlyList, List, Task, AiAssistant (+4 more)

### Community 78 - "SalesReturn.tsx"
Cohesion: 0.09
Nodes (46): asStr(), csvCell(), DATE_PRESETS, DateFilterModal(), DatePreset, dateRangeFor(), emptyHeader(), formatPrettyDate() (+38 more)

### Community 79 - "UiHookContext"
Cohesion: 0.06
Nodes (47): Fields, Action, Func, GeneratedRegex, HashSet, IDictionary, IEnumerable, IReadOnlyDictionary (+39 more)

### Community 80 - "ERP.Domain.Entities"
Cohesion: 0.04
Nodes (34): DbSet, IApplicationDbContext, AdmClient, AdmClientMenu, AdmCompanyMenu, AdmGroup, DateTime, AdmGroupMenu (+26 more)

### Community 81 - "master.ts"
Cohesion: 0.12
Nodes (38): asStr(), blankRow(), DivisionDepartments(), KEY_FIELDS, asNum(), asStr(), ItemChildren(), MOVED (+30 more)

### Community 82 - "adapter.ts"
Cohesion: 0.12
Nodes (26): MetaFormRoute(), MetaListRoute(), useScreen(), MasterPage, seed(), today(), toMasterConfig(), WIDGETS (+18 more)

### Community 83 - "MasterController"
Cohesion: 0.12
Nodes (20): char, hasMore, Label, rows, SaveError, Dictionary, Field, HttpDelete (+12 more)

### Community 84 - "devDependencies"
Cohesion: 0.13
Nodes (15): dependencies, lucide-react, react, react-dom, react-router-dom, recharts, tailwindcss, @tailwindcss/vite (+7 more)

### Community 85 - "ERPDbContext"
Cohesion: 0.02
Nodes (54): IdentityRole, ModelBuilder, DateTime, FmSubCurr, DateTime, OmCountry, DateTime, OmCustComp (+46 more)

### Community 86 - "AiChat"
Cohesion: 0.10
Nodes (21): Call, message, CancellationToken, Dictionary, IConfiguration, IHttpClientFactory, ILogger, int (+13 more)

### Community 87 - "MasterPage.tsx"
Cohesion: 0.11
Nodes (40): asStr(), Cell(), emptyForm(), FieldInput(), groupFields(), Lines, MasterForm(), MasterPage() (+32 more)

### Community 88 - "menus.ts"
Cohesion: 0.14
Nodes (34): blank(), MenuEntryForm(), Props, toOptions(), emptyPerm(), MenuManagement(), PERM_FIELDS, PermKey (+26 more)

### Community 89 - "UiDataEngine"
Cohesion: 0.13
Nodes (20): P, Action, CancellationToken, Column, Dictionary, DynamicParameters, Exception, Func (+12 more)

### Community 90 - "auth.ts"
Cohesion: 0.15
Nodes (20): App(), ProfileDialog(), Props, clearRememberedUser(), getRememberedUser(), setRememberedUser(), api(), b64ToBuf() (+12 more)

### Community 91 - "SalesOrder.tsx"
Cohesion: 0.15
Nodes (29): asStr(), creditLimitOf(), CSV_COLS, csvCell(), htmlEsc(), InlineSoTax(), money(), num() (+21 more)

### Community 92 - "behaviours.tsx"
Cohesion: 0.18
Nodes (16): Add, B, BehavioursTab(), byColumn(), colOpts(), Ctx, Edit, fieldOpts() (+8 more)

### Community 93 - ".SaveAsync"
Cohesion: 0.13
Nodes (16): Dictionary, IReadOnlyList, JsonElement, List, ok, PropertyInfo, result, Task (+8 more)

### Community 94 - "UiDesignerController"
Cohesion: 0.12
Nodes (21): GenerateRequest, RowRequest, CancellationToken, Dictionary, DynamicParameters, GenFk, HttpDelete, HttpGet (+13 more)

### Community 95 - "frontend/src/components/MainLayout.tsx"
Cohesion: 0.10
Nodes (38): cacheKeyFor(), hrefFor(), MainLayout(), MenuNode, readMenuCache(), writeMenuCache(), Hit, MenuSearch() (+30 more)

### Community 96 - ".NotFound"
Cohesion: 0.15
Nodes (19): CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult, lines (+11 more)

### Community 97 - "UiDesignerController"
Cohesion: 0.16
Nodes (17): LayoutOrError, Review, ReviewApplyRequest, SaveTemplateRequest, List, Body, CancellationToken, HttpDelete (+9 more)

### Community 98 - "ScreenDesigner.tsx"
Cohesion: 0.07
Nodes (33): Add, addRow(), camel(), Change, dropRow(), Edit, FieldsTab(), GROUPS (+25 more)

### Community 99 - "MaterialReceipt.tsx"
Cohesion: 0.07
Nodes (23): Binds, ProbeSpec, Dep, UiFilterDef, Func, GeneratedRegex, IEnumerable, IReadOnlyDictionary (+15 more)

### Community 100 - "MetadataStore"
Cohesion: 0.11
Nodes (20): DocRow, IServiceScopeFactory, SemaphoreSlim, Snapshot, CancellationToken, DateTime, ILogger, IReadOnlyCollection (+12 more)

### Community 101 - "UserManagement.tsx"
Cohesion: 0.17
Nodes (23): DivOpt, EditTarget, emptyForm(), LocOpt, UserFormModal(), UserManagement(), api(), CompanyOpt (+15 more)

### Community 102 - "ERP.SharedKernel"
Cohesion: 0.11
Nodes (13): Guid, Branch, Guid, IReadOnlyCollection, List, Company, DateTime, Guid (+5 more)

### Community 103 - "WebAuthnController"
Cohesion: 0.06
Nodes (41): AdmLoginRequest, AuthenticatorAssertionRawResponse, AuthenticatorAttestationRawResponse, IFido2, AllowAnonymous, CancellationToken, HttpPost, IActionResult (+33 more)

### Community 104 - "companies.ts"
Cohesion: 0.15
Nodes (23): CompanySwitcher(), initials(), Props, asStr(), buildRevenue(), CompanyRevenue(), api(), Company (+15 more)

### Community 105 - "compilerOptions"
Cohesion: 0.08
Nodes (24): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection, moduleResolution (+16 more)

### Community 106 - ".RegisterAsync"
Cohesion: 0.16
Nodes (13): RoleManager, Task, IIdentityService, DateTime, Guid, IJwtTokenGenerator, AuthResponse, ERPDbContext (+5 more)

### Community 107 - "AssistantController"
Cohesion: 0.18
Nodes (14): ERP.API.Ai, CancellationToken, Dictionary, HttpGet, HttpPost, IActionResult, JsonElement, List (+6 more)

### Community 108 - "Node.js"
Cohesion: 0.08
Nodes (23): API documentation, Building Node.js, Collaborator emeriti, Collaborators, Contributing to Node.js, Current and LTS releases, Current project team members, Download (+15 more)

### Community 109 - "UiScreenDef"
Cohesion: 0.15
Nodes (19): SourceRow, Dictionary, HashSet, SrcBuild, IReadOnlyDictionary, IReadOnlyList, JsonElement, LocalText (+11 more)

### Community 110 - "ERP.Application.Common.Interfaces"
Cohesion: 0.07
Nodes (20): ERP.API.Controllers, ERP.API.Metadata, ERP.Persistence.Services, ERP.API.Tests, ERP.Persistence, ERP.Application.Common.Interfaces, ERP.API.Masters, FactAttribute (+12 more)

### Community 111 - "Metadata-Driven UI — Plan"
Cohesion: 0.07
Nodes (26): 10. Phases, 11. Data change vs. code change, after this work, 12. Risks, 13. Decisions needed before Phase 0, 14. Lookups and dependent lists (2026-10-30), 15. A master's own lists: CHILD grids on the side rail (2026-11-03), 16. Every master on metadata (2026-11-04), 17. The pull window: Sales Invoice "Item Pull" on metadata (2026-11-04) (+18 more)

### Community 112 - "generate.mjs"
Cohesion: 0.09
Nodes (16): ALIASES, backend, HOOKS, ids, js(), lookupFor(), lookups, masterKeys (+8 more)

### Community 113 - "MCP Integration — How It Works"
Cohesion: 0.09
Nodes (20): 1. ERP‑as‑MCP‑server (`ErpMcpTools`), 2. Oracle developer MCP (`tools/oracle-mcp`), 3. The shared tool surface (used by both #1 and the in‑app chat), Configuration (`.mcp.json`), Configuration reference, File map, `IAiAssistant` — whitelisted reports, `IAiChat` — free‑form chat with *proposed* creates (+12 more)

### Community 114 - "designer.ts"
Cohesion: 0.06
Nodes (60): ProcEditor(), TableInput(), Modal(), KIND, ReviewDialog(), SaveTemplateDialog(), TemplatesManager(), Line (+52 more)

### Community 115 - "compilerOptions"
Cohesion: 0.10
Nodes (20): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, moduleResolution, noEmit (+12 more)

### Community 116 - "UiController"
Cohesion: 0.21
Nodes (13): ClaimsPrincipal, Authorize, CancellationToken, DateTime, HttpGet, HttpPost, IActionResult, IConfiguration (+5 more)

### Community 117 - "chat.ts"
Cohesion: 0.17
Nodes (12): ChatErp(), api(), ChatReply, ChatTurn, confirmCreate(), ConfirmResult, CreatePlan, sendChat() (+4 more)

### Community 118 - "MasterDef"
Cohesion: 0.12
Nodes (11): asNum(), asStr(), CustomerCompanies(), KEY_FIELDS, MOVED, Nav, NAV_META, NAVS (+3 more)

### Community 119 - "GetCompanyByIdQueryHandler"
Cohesion: 0.07
Nodes (33): Alias, BExtra, BSection, BSlot, GenColumn, GridSlot, JsonNode, SqlBatch (+25 more)

### Community 120 - "OtInvoiceHead"
Cohesion: 0.21
Nodes (15): AddCustCompDivnDto, CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult (+7 more)

### Community 121 - "Result"
Cohesion: 0.23
Nodes (15): fmt(), num(), NUMERIC, PullWindow(), Row, clampQty(), empty(), mergePulled() (+7 more)

### Community 122 - "UiResolver.cs"
Cohesion: 0.13
Nodes (17): UiMenuLink, IMemoryCache, JsonElement, CacheKey, ClientAction, ClientField, ClientFlag, ClientList (+9 more)

### Community 123 - "UiPublisher"
Cohesion: 0.20
Nodes (11): PublishRequest, CancellationToken, DateTime, ILogger, IReadOnlyList, string, Task, ActiveRow (+3 more)

### Community 124 - "DapperSqlQuery"
Cohesion: 0.23
Nodes (12): CommandDefinition, IDbConnection, IDbTransaction, CancellationToken, DataTable, ERPDbContext, Func, IReadOnlyDictionary (+4 more)

### Community 125 - "GetBranchesQueryHandler"
Cohesion: 0.52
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
Cohesion: 0.40
Nodes (3): IReadOnlyDictionary, IReadOnlySet, UiRegistry

### Community 130 - ".Run"
Cohesion: 0.28
Nodes (11): CancellationToken, Dictionary, Func, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult (+3 more)

### Community 131 - ".Success"
Cohesion: 0.11
Nodes (8): CreateBranchCommandHandler, CreateCompanyCommandHandler, GetBranchesQueryHandler, GetCompanyByIdQueryHandler, IdentityService, IIdentityService, IRequestHandler, Result

### Community 132 - "TIDS ERP — MCP Integration"
Cohesion: 0.14
Nodes (13): 1. What it is, 2. Endpoint & URL, 3. Authentication, 4. Tools exposed, 5. Safety model, 6. Connecting a client, 7. Operations checklist, 8. Extending the tool surface (+5 more)

### Community 133 - "Screen Designer — create a screen and put it on a menu"
Cohesion: 0.06
Nodes (31): 10. Quick checklist, 1. Before you start, 2. Create the screen from a template, 2b. Design it visually (tab **Builder**), 2c. Buttons on a record (tab **Buttons**), 2d. What the screen does on save (tab **Behaviours**), 2e. Your own templates, 2f. Add a totals card (button **Totals card**) (+23 more)

### Community 134 - ".Create"
Cohesion: 0.09
Nodes (22): IDisposable, OpenLine, DbFact, Dictionary, IServiceScope, ITestOutputHelper, JsonElement, List (+14 more)

### Community 135 - "ISqlQuery"
Cohesion: 0.07
Nodes (36): CancellationToken, HttpGet, IActionResult, IWebHostEnvironment, string, Task, InvoiceReportController, CancellationToken (+28 more)

### Community 136 - "AuthService"
Cohesion: 0.17
Nodes (11): Dashboard(), DashboardCharts, DIST_COLORS, pct(), api(), DashboardSummary, DistributionSlice, fetchDashboard() (+3 more)

### Community 137 - "MasterMcpService"
Cohesion: 0.16
Nodes (24): ItemUomPicker(), Props, asStr(), MaterialReceipt(), money(), MrvForm(), num(), Opt (+16 more)

### Community 138 - "admin.ts"
Cohesion: 0.44
Nodes (10): AdminDashboard(), AdminUser, api(), Company, fetchAllMenus(), fetchCompanies(), fetchPermissions(), fetchUsersByCompany() (+2 more)

### Community 139 - "MenuController"
Cohesion: 0.22
Nodes (7): MenuDto, HttpGet, IActionResult, IEnumerable, Task, MenuController, MenuDto

### Community 140 - "ruleLogic.ts"
Cohesion: 0.11
Nodes (48): ActionCard(), ActionsTab(), Add, Edit, KINDS, PERMS, Remove, SOURCES (+40 more)

### Community 141 - "UiDesignerController"
Cohesion: 0.18
Nodes (12): BPlan, GeneratedRegex, Regex, CancellationToken, HttpGet, HttpPost, IActionResult, IReadOnlyDictionary (+4 more)

### Community 142 - "src/ERP.Infrastructure/DependencyInjection.cs"
Cohesion: 0.10
Nodes (14): ERP.Infrastructure.Security, ERP.Infrastructure.Services, ERP.Infrastructure, IHttpContextAccessor, IConfiguration, IServiceCollection, DependencyInjection, DateTime (+6 more)

### Community 143 - "ERP.Application.csproj"
Cohesion: 0.18
Nodes (9): AutoMapper (16.1.1), FluentValidation (12.1.1), FluentValidation.DependencyInjectionExtensions (12.1.1), Microsoft.EntityFrameworkCore (10.0.9), net10.0, MediatR (14.1.0), Microsoft.NET.Sdk, net10.0 (+1 more)

### Community 144 - "FavoritesController"
Cohesion: 0.18
Nodes (12): Linked, MasterFromTableRequest, Skipped, CancellationToken, GeneratedRegex, HttpPost, IActionResult, List (+4 more)

### Community 145 - "MetaGrid.tsx"
Cohesion: 0.24
Nodes (13): CONFIDENCE, done(), MastersFromTables(), problemOf(), Row, masterFromTable(), MasterFromTableResult, Confidence (+5 more)

### Community 146 - ".Handle"
Cohesion: 0.22
Nodes (9): AbstractValidator, CreateBranchCommandValidator, CreateCompanyCommandValidator, CancellationToken, Guid, Task, CreateCompanyCommand, CreateCompanyCommandHandler (+1 more)

### Community 147 - ".Add"
Cohesion: 0.33
Nodes (6): Params, DynamicParameters, int, Sql, SqlBatch, StringBuilder

### Community 148 - "index.mjs"
Cohesion: 0.20
Nodes (4): READ_TOOLS, server, transport, WRITE_TOOL

### Community 149 - "ReviewChange"
Cohesion: 0.25
Nodes (9): bool, object, Action, BField, int, List, string, Review (+1 more)

### Community 150 - "ControllerBase"
Cohesion: 0.17
Nodes (12): IPublisher, CancellationToken, DbFact, Dictionary, IServiceScope, ITestOutputHelper, JsonElement, List (+4 more)

### Community 151 - "ERP.slnx"
Cohesion: 0.22
Nodes (6): net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk

### Community 152 - "ERP.Modules.Sales.Application.csproj"
Cohesion: 0.14
Nodes (10): net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.Extensions.Configuration.Abstractions (10.0.9), Microsoft.Extensions.DependencyInjection.Abstractions (10.0.9), Microsoft.NET.Sdk (+2 more)

### Community 153 - "extract-registry.mjs"
Cohesion: 0.22
Nodes (8): entry, esbuild, file, iconImport, icons, masters, root, stubs

### Community 154 - "ERP.Domain.csproj"
Cohesion: 0.29
Nodes (5): net10.0, MediatR (14.1.0), Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk

### Community 155 - "ItemPicker.tsx"
Cohesion: 0.60
Nodes (4): ItemPicker(), Props, ItemHit, searchItems()

### Community 156 - "ERP.API.csproj"
Cohesion: 0.25
Nodes (7): FastReport.Core (2025.1.18), Fido2.AspNet (4.0.1), Microsoft.AspNetCore.OpenApi (10.0.9), ModelContextProtocol.AspNetCore (2.0.0), Scalar.AspNetCore (2.16.10), Microsoft.NET.Sdk.Web, net10.0

### Community 157 - "ERPDbContext"
Cohesion: 0.13
Nodes (14): 1. What the research found, 2. The design, 3. Phases, 4. Risks, 5. Testing, 6. Not in this plan, Defects to fix first, Phase 0 — Fix the foundation (S) (+6 more)

### Community 158 - "MetadataPoller"
Cohesion: 0.29
Nodes (5): BackgroundService, CancellationToken, Task, TimeSpan, MetadataPoller

### Community 159 - "strip_identity_column.py"
Cohesion: 0.33
Nodes (6): main(), Strip an identity column from an Oracle export script.  Exports from SQL Devel, Split a comma-separated list, ignoring commas inside quotes or brackets., Return (cleaned sql, statements changed, statements skipped)., split_top_level(), strip()

### Community 160 - "tids-oracle"
Cohesion: 0.29
Nodes (6): ORACLE_CONNECT, ORACLE_MCP_ALLOW_WRITES, ORACLE_PASSWORD, ORACLE_USER, node, tids-oracle

### Community 161 - "Company"
Cohesion: 0.25
Nodes (6): InlineData, string, UiRowKeys, Fact, UiRowKeysTests, Theory

### Community 162 - "Entity"
Cohesion: 0.12
Nodes (9): Entity, IEquatable, IReadOnlyCollection, List, AggregateRoot, DateTime, DomainEvent, IDomainEvent (+1 more)

### Community 163 - "ERP.Infrastructure.csproj"
Cohesion: 0.29
Nodes (6): BCrypt.Net-Next (4.2.0), Microsoft.AspNetCore.Authentication.JwtBearer (10.0.9), Serilog.AspNetCore (10.0.0), net10.0, System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk

### Community 164 - ".Ident"
Cohesion: 0.33
Nodes (6): ICON_LIBRARY, ICON_NAMES, ICON_RULES, iconForMenu(), MENU_ICONS, resolveIcon()

### Community 165 - "IAuthService"
Cohesion: 0.43
Nodes (6): IRequest, CancellationToken, Task, GetCompanyByIdQuery, GetCompanyByIdQueryHandler, CompanyDto

### Community 166 - "ERP.Persistence.csproj"
Cohesion: 0.17
Nodes (10): Dapper (2.1.79), Microsoft.IdentityModel.Tokens (8.19.1), Oracle.EntityFrameworkCore (10.23.26200), net10.0, Microsoft.AspNetCore.Identity.EntityFrameworkCore (10.0.9), System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk, net10.0 (+2 more)

### Community 167 - "ERP.Identity.csproj"
Cohesion: 0.16
Nodes (16): CancellationToken, DateTime, HttpGet, HttpPost, HttpPut, IActionResult, List, Task (+8 more)

### Community 169 - "actions.tsx"
Cohesion: 0.42
Nodes (7): evaluate(), isNum(), looseEq(), num(), strictEq(), truthy(), Vars

### Community 170 - ".Eval"
Cohesion: 0.11
Nodes (18): ConditionalWeakTable, ParentField, Error, GeneratedRegex, IMemoryCache, int, IReadOnlyDictionary, JsonElement (+10 more)

### Community 171 - ".AddUiMetadata"
Cohesion: 0.40
Nodes (3): IConfiguration, IServiceCollection, MetadataServiceCollectionExtensions

### Community 172 - "Result"
Cohesion: 0.33
Nodes (4): JavaScriptEncoder, JsonSerializerOptions, JsonElement, UiJson

### Community 173 - "ERP.Modules.Purchase.Infrastructure.csproj"
Cohesion: 0.40
Nodes (4): net10.0, Microsoft.Extensions.Configuration.Abstractions (10.0.9), Microsoft.Extensions.DependencyInjection.Abstractions (10.0.9), Microsoft.NET.Sdk

### Community 174 - "ERP.Modules.Sales.Infrastructure.csproj"
Cohesion: 0.09
Nodes (19): PendingProbe, ProbeCond, ScreenPlan, Func, IReadOnlySet, JsonElement, UiLogic, CancellationToken (+11 more)

### Community 175 - "OmUom"
Cohesion: 0.40
Nodes (3): ConcurrentDictionary, UiDataGenerations, UiLookupCacheKey

### Community 181 - "UiCompiler"
Cohesion: 0.05
Nodes (48): Errors, Issues, LookupRow, CancellationToken, Field, Func, GeneratedRegex, IReadOnlyDictionary (+40 more)

### Community 182 - "getToken"
Cohesion: 0.12
Nodes (13): GuestOnly(), MasterFormRoute(), MasterRoute(), MaterialReceipt, MenuManagement, RequireAuth(), RequireSuperAdmin(), SalesInvoice (+5 more)

### Community 183 - "OtInvoiceItem"
Cohesion: 0.43
Nodes (6): CancellationToken, Guid, Task, CreateBranchCommand, CreateBranchCommandHandler, CreateBranchCommandValidator

### Community 184 - "AdmGroupMenu"
Cohesion: 0.11
Nodes (15): ControllerBase, MenuController, CancellationToken, HttpGet, IActionResult, Task, DashboardController, HttpDelete (+7 more)

### Community 185 - "FmCompany"
Cohesion: 0.13
Nodes (15): eslint, @eslint/js, eslint-plugin-react-refresh, devDependencies, eslint, @eslint/js, eslint-plugin-react-refresh, globals (+7 more)

### Community 186 - "FmDivision"
Cohesion: 0.04
Nodes (38): ERP.Domain.Entities, ERP.Identity, ERP.Application.Companies.Queries.GetCompanyById, ERP.Application.Companies.Commands.CreateCompany, ERP.Application.Branches.Queries.GetBranches, ERP.SharedKernel, ERP.Application.Branches.Commands.CreateBranch, ERP.Contracts (+30 more)

### Community 187 - ".MapResult"
Cohesion: 0.40
Nodes (4): LoginRequest, RefreshTokenRequest, RegisterRequest, UserDto

### Community 188 - "src/ERP.API/Program.cs"
Cohesion: 0.28
Nodes (5): ERP.API.Mcp, HttpContext, IApplicationBuilder, string, McpApiKeyMiddleware

### Community 189 - "FmExchangeRate"
Cohesion: 0.29
Nodes (6): Description, McpServerTool, CancellationToken, JsonElement, Task, ErpMcpTools

### Community 190 - "SrcPlan"
Cohesion: 0.33
Nodes (4): ERP.Modules.Purchase.Infrastructure, IConfiguration, IServiceCollection, DependencyInjection

### Community 191 - "OracleClobParameter"
Cohesion: 0.33
Nodes (4): ICustomQueryParameter, IDbCommand, string, OracleClobParameter

### Community 192 - "Branch"
Cohesion: 0.12
Nodes (6): ApplicationUser, AuditableEntity, Branch, Company, IdentityUser, IMultiTenant

### Community 193 - "FmSubCurr"
Cohesion: 0.44
Nodes (5): HttpGet, HttpPost, IActionResult, Task, AdminController

### Community 194 - "OmCity"
Cohesion: 0.15
Nodes (13): FieldType, GridConfig, LookupLoadOpts, LookupOption, MasterColumnConfig, MasterConfig, MasterFieldConfig, Lines (+5 more)

### Community 197 - "OmCustCompDivn"
Cohesion: 0.62
Nodes (5): AskErp(), api(), askErp(), AskResult, fetchSuggestions()

### Community 198 - "ERP.Contracts"
Cohesion: 0.11
Nodes (18): ActionResult, ISender, ApiControllerBase, HttpGet, HttpPost, IActionResult, Task, BranchController (+10 more)

### Community 200 - "FmMainAccount"
Cohesion: 0.50
Nodes (3): IConfiguration, IServiceCollection, DependencyInjection

### Community 201 - "CustomerCompanies.tsx"
Cohesion: 0.33
Nodes (4): ERP.Modules.Sales.Infrastructure, IConfiguration, IServiceCollection, DependencyInjection

### Community 202 - "OmCustGroup"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, preview, test

### Community 203 - "OmCustCompPriceList"
Cohesion: 0.33
Nodes (5): Microsoft.NET.Test.Sdk (17.14.1), xunit (2.9.3), xunit.runner.visualstudio (3.1.4), net10.0, Microsoft.NET.Sdk

### Community 205 - "OmItemGroupDivision"
Cohesion: 0.40
Nodes (3): ERP.Application, IServiceCollection, DependencyInjection

### Community 206 - "OmItemSubType"
Cohesion: 0.40
Nodes (4): name, private, type, version

## Knowledge Gaps
- **937 isolated node(s):** `node`, `ORACLE_USER`, `ORACLE_PASSWORD`, `ORACLE_CONNECT`, `ORACLE_MCP_ALLOW_WRITES` (+932 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **51 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ERPDbContext` connect `ERPDbContext` to `AggregateRoot`, `ISqlQuery`, `ERP.Identity.csproj`, `.Eval`, `AdmGroupMenu`, `FmDivision`, `OmCustComp`, `.Ok`, `.OracleError`, `MenusController`, `CompaniesController`, `OmCustCreditDiv`, `OtGrItem`, `ERP.Domain.Entities`, `ItemChildren.tsx`, `MasterController`, `FmCurrency`, `FmDepartment`, `FmExchangeRate`, `FmMainAccount`, `FmSubAccount`, `OmSuppTerm`, `.SaveAsync`, `UiDesignerController`, `.NotFound`, `OmTerm`, `OmUom`, `OtCustSaleRetHead`, `ERP.SharedKernel`, `OtGrHead`, `OmReason`, `UiController`, `OtInvoiceHead`, `UiPublisher`?**
  _High betweenness centrality (0.061) - this node is a cross-community bridge._
- **Why does `ERP.Application.Common.Interfaces` connect `ERP.Application.Common.Interfaces` to `.NotFound`, `MetadataStore`, `WebAuthnController`, `ISqlQuery`, `.RegisterAsync`, `AssistantController`, `AiAssistant`, `src/ERP.Infrastructure/DependencyInjection.cs`, `UiHookContext`, `ERP.Domain.Entities`, `.Handle`, `UiCompiler`, `OtInvoiceItem`, `AdmGroupMenu`, `UiDataEngine`, `FmDivision`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Why does `UiDataEngine` connect `.Eval` to `.Run`, `ISqlQuery`, `.FindPart`, `UiScreenDef`, `ERP.Modules.Sales.Infrastructure.csproj`, `ERPDbContext`, `UiDataEngine`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **What connects `node`, `ORACLE_USER`, `ORACLE_PASSWORD` to the rest of the system?**
  _937 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `AggregateRoot` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
- **Should `TIDS_ERP_WEB/frontend/src/components/Login.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._
- **Should `lookup.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08478513356562137 - nodes in this community are weakly interconnected._