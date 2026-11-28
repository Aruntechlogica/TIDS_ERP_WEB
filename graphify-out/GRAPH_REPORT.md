# Graph Report - new-session-2cfa5d  (2026-11-26)

## Corpus Check
- 382 files · ~516,269 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3969 nodes · 8735 edges · 243 communities (188 shown, 55 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 501 edges (avg confidence: 0.79)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `bde15142`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ERPDbContext
- TIDS_ERP_WEB/frontend/src/components/Login.tsx
- lookup.tsx
- AuthService
- SalesInvoice.tsx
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
- InvoiceController
- UiDesignerController
- MenusController
- pull.tsx
- 4. The waves: module by module
- invoices.ts
- AiAssistant
- SalesReturn.tsx
- UiFieldError
- IApplicationDbContext
- master.ts
- api.ts
- MasterController
- dependencies
- ERPDbContext
- AiChat
- MasterPage.tsx
- menus.ts
- UiDesignerController
- auth.ts
- SalesOrder.tsx
- behaviours.tsx
- MasterMcpService
- UiDesignerController
- frontend/src/components/MainLayout.tsx
- .NotFound
- UiDesignerController
- ScreenDesigner.tsx
- UiLookupRulesTests
- MetadataStore
- UserManagement.tsx
- Company
- WebAuthnController
- companies.ts
- compilerOptions
- .RegisterAsync
- AssistantController
- Node.js
- UiFieldDef
- ERP.Application.Common.Interfaces
- Metadata-Driven UI — Plan
- generate.mjs
- MCP Integration — How It Works
- designer.ts
- compilerOptions
- UiController
- chat.ts
- .SaveChangesAsync
- .FindPart
- .Ok
- PullWindow.tsx
- UiResolver.cs
- UiPublisher
- ISqlQuery
- Result
- http
- Part 2 — Config-driven Master Screens (built this session)
- oracle-mcp/package.json
- UiResolver
- .Run
- IRequestHandler
- TIDS ERP — MCP Integration
- Screen Designer — create a screen and put it on a menu
- ChildRowsDbTests
- MaterialReceiptController
- UiTableDictionary
- listMaster
- admin.ts
- MenuController
- actions.tsx
- UiRequestCtx
- ICurrentUserService
- ERP.Application.csproj
- .MasterFromTable
- masters.tsx
- InvoiceRefsDbTests
- .Build
- index.mjs
- ReviewChange
- LookupDbTests
- ERP.slnx
- ERP.Modules.Sales.Infrastructure.csproj
- extract-registry.mjs
- ERP.Domain.csproj
- ItemPicker.tsx
- ERP.API.csproj
- 3. Phases
- MetadataPoller
- strip_identity_column.py
- tids-oracle
- .Part
- ERP.SharedKernel
- ERP.Infrastructure.csproj
- .CheckLookupsAsync
- .Create
- ERP.Identity.csproj
- SalesOrderController
- ValueObject
- UiScreenDef
- UiDataEngine
- .AddUiMetadata
- DapperSqlQuery
- ERP.Modules.Purchase.Infrastructure.csproj
- UiLookupDef
- MetaGrid.tsx
- Workflow: graphify
- React + TypeScript + Vite
- frontend/src/vite-env.d.ts
- tsconfig.json
- UiPullDefTests
- UiCompiler
- getToken
- .Handle
- FavoritesController
- devDependencies
- OmArea
- menuRoutes.ts
- McpApiKeyMiddleware
- ErpMcpTools
- .MapResult
- OracleClobParameter
- Branch
- AdminController
- registry.ts
- AGENTS.md
- OmCustGroup
- assistant.ts
- ERP.Contracts
- JwtTokenGenerator
- OmCustGroupType
- OmReason
- scripts
- ERP.API.Tests.csproj
- IAuthService
- dashboard.ts
- frontend/package.json
- CompaniesController
- OtCustSaleRetItem
- eslint-plugin-react-hooks
- @types/react
- typescript
- typescript-eslint
- @vitejs/plugin-react
- .CheckLookupChainsAsync
- .Eval
- OmPriceList
- .AddSalesModule
- OtSoItem
- .AddPurchaseModule
- npm
- npx
- rules/graphify.md
- CLAUDE.md
- corepack
- ERP.Application
- ControllerBase
- .AddPersistence
- FmMainSub
- FmSubAccount
- OmCustCreditDiv
- OmItemGroup
- OmItemSubGroup
- OmSalesmanCompDivn
- OmSuppCategory
- OmSuppItem
- OmUom
- OtCustSaleRetHead
- OtGrHead
- OtGrItem
- OtInvoiceItem

## God Nodes (most connected - your core abstractions)
1. `Node.js Changelog` - 315 edges
2. `ERPDbContext` - 110 edges
3. `ERP.Domain.Entities` - 101 edges
4. `UiDataEngine` - 66 edges
5. `InvoiceController` - 51 edges
6. `UiCompiler` - 50 edges
7. `ERP.Application.Common.Interfaces` - 50 edges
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

## Communities (243 total, 55 thin omitted)

### Community 0 - "ERPDbContext"
Cohesion: 0.14
Nodes (7): AggregateRoot, AuditableEntity, IMultiTenant, Entity, ERPDbContext, IApplicationDbContext, IdentityDbContext

### Community 1 - "TIDS_ERP_WEB/frontend/src/components/Login.tsx"
Cohesion: 0.10
Nodes (13): [error, setError], handleSubmit(), [loading, setLoading], [password, setPassword], passwordError, [remember, setRemember], [showPass, setShowPass], [success, setSuccess] (+5 more)

### Community 2 - "lookup.tsx"
Cohesion: 0.09
Nodes (32): DepRow, DISPLAYS, FillAdder(), FillRow, Filter, FilterEntry, LookupLinks(), NewLookup (+24 more)

### Community 3 - "AuthService"
Cohesion: 0.18
Nodes (5): AdmLoginRequest, AuthController, GeneratePasswordRequest, AuthService, IAuthService

### Community 4 - "SalesInvoice.tsx"
Cohesion: 0.09
Nodes (37): asStr(), creditLimitOf(), CSV_COLS, csvCell(), DATE_PRESETS, DateFilterModal(), DatePreset, dateRangeFor() (+29 more)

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
Nodes (28): Modal(), Line, TotalsCardDialog(), camel(), guessLabel(), NUMERIC, yes(), Add (+20 more)

### Community 13 - "TIDS_ERP_WEB/frontend/src/components/Dashboard.tsx"
Cohesion: 0.50
Nodes (3): data, Icon, stats

### Community 70 - "Node.js Changelog"
Cohesion: 0.01
Nodes (315): 2009.06.11, Version 0.0.3, 2009.06.13, Version 0.0.4, 2009.06.18, Version 0.0.5, 2009.06.24, Version 0.0.6, 2009.06.30, Version 0.1.0, 2009.07.27, Version 0.1.1, 2009.08.01, Version 0.1.2, 2009.08.06, Version 0.1.3 (+307 more)

### Community 71 - "InvoiceController"
Cohesion: 0.16
Nodes (14): CancellationToken, HttpDelete, HttpGet, HttpPost, IActionResult, string, Task, AddCustCompDivnDto (+6 more)

### Community 72 - "UiDesignerController"
Cohesion: 0.13
Nodes (20): Deps, FkInfo, Id, LookupTestRequest, Param, CancellationToken, Column, Dictionary (+12 more)

### Community 73 - "MenusController"
Cohesion: 0.08
Nodes (28): Authorize, HttpGet, HttpPost, HttpPut, IActionResult, List, string, Task (+20 more)

### Community 74 - "pull.tsx"
Cohesion: 0.14
Nodes (29): Fold(), Segment(), TextIn(), Toggle(), field(), bySeq(), extrasOf(), guessParams() (+21 more)

### Community 75 - "4. The waves: module by module"
Cohesion: 0.09
Nodes (21): 1. Where we are, 2. How each module is done, 3. Foundations: engine work that unblocks whole modules, 4. The waves: module by module, 5. Decisions needed, 6. Risks, 7. Tracking, Appendix A — Legacy forms with no metadata screen yet (+13 more)

### Community 76 - "invoices.ts"
Cohesion: 0.12
Nodes (38): InvoiceForm(), ReturnForm(), addCustomerCompanyDivision(), api(), cached(), confirmInvoice(), createInvoice(), EligibleCustomer (+30 more)

### Community 77 - "AiAssistant"
Cohesion: 0.26
Nodes (12): CancellationToken, IConfiguration, IHttpClientFactory, ILogger, IReadOnlyList, List, Task, AiAssistant (+4 more)

### Community 78 - "SalesReturn.tsx"
Cohesion: 0.08
Nodes (47): asStr(), csvCell(), DATE_PRESETS, DateFilterModal(), DatePreset, dateRangeFor(), emptyHeader(), formatPrettyDate() (+39 more)

### Community 79 - "UiFieldError"
Cohesion: 0.07
Nodes (46): Fields, Action, Func, GeneratedRegex, HashSet, IDictionary, IEnumerable, IReadOnlyDictionary (+38 more)

### Community 80 - "IApplicationDbContext"
Cohesion: 0.04
Nodes (32): DbSet, IApplicationDbContext, AdmClient, AdmClientMenu, AdmCompanyMenu, AdmGroup, DateTime, AdmGroupMenu (+24 more)

### Community 81 - "master.ts"
Cohesion: 0.08
Nodes (51): asNum(), asStr(), CustomerCompanies(), KEY_FIELDS, MOVED, Nav, NAV_META, NAVS (+43 more)

### Community 82 - "api.ts"
Cohesion: 0.13
Nodes (23): MetaFormRoute(), MetaListRoute(), useScreen(), getUserId(), getActiveCompCode(), seed(), toMasterConfig(), Cached (+15 more)

### Community 83 - "MasterController"
Cohesion: 0.12
Nodes (20): char, hasMore, Label, rows, SaveError, Dictionary, Field, HttpDelete (+12 more)

### Community 84 - "dependencies"
Cohesion: 0.13
Nodes (15): dependencies, lucide-react, react, react-dom, react-router-dom, recharts, tailwindcss, @tailwindcss/vite (+7 more)

### Community 85 - "ERPDbContext"
Cohesion: 0.02
Nodes (79): ERP.Domain.Entities, IdentityRole, ModelBuilder, DateTime, FmCurrency, DateTime, FmDepartment, DateTime (+71 more)

### Community 86 - "AiChat"
Cohesion: 0.10
Nodes (21): Call, message, CancellationToken, Dictionary, IConfiguration, IHttpClientFactory, ILogger, int (+13 more)

### Community 87 - "MasterPage.tsx"
Cohesion: 0.10
Nodes (32): asStr(), Cell(), emptyForm(), FieldInput(), groupFields(), Lines, MasterForm(), MasterPage() (+24 more)

### Community 88 - "menus.ts"
Cohesion: 0.14
Nodes (33): blank(), MenuEntryForm(), Props, toOptions(), emptyPerm(), MenuManagement(), PERM_FIELDS, PermKey (+25 more)

### Community 89 - "UiDesignerController"
Cohesion: 0.11
Nodes (26): BPlan, JsonNode, CancellationToken, ConcurrentDictionary, Func, GeneratedRegex, HttpGet, HttpPost (+18 more)

### Community 90 - "auth.ts"
Cohesion: 0.15
Nodes (20): App(), ProfileDialog(), Props, clearRememberedUser(), getRememberedUser(), setRememberedUser(), api(), b64ToBuf() (+12 more)

### Community 91 - "SalesOrder.tsx"
Cohesion: 0.16
Nodes (28): asStr(), creditLimitOf(), CSV_COLS, csvCell(), htmlEsc(), InlineSoTax(), money(), num() (+20 more)

### Community 92 - "behaviours.tsx"
Cohesion: 0.18
Nodes (16): Add, B, BehavioursTab(), byColumn(), colOpts(), Ctx, Edit, fieldOpts() (+8 more)

### Community 93 - "MasterMcpService"
Cohesion: 0.13
Nodes (16): Dictionary, IReadOnlyList, JsonElement, List, ok, PropertyInfo, result, Task (+8 more)

### Community 94 - "UiDesignerController"
Cohesion: 0.11
Nodes (24): GenerateRequest, RowRequest, CancellationToken, Dictionary, DynamicParameters, GeneratedRegex, GenFk, HttpDelete (+16 more)

### Community 95 - "frontend/src/components/MainLayout.tsx"
Cohesion: 0.12
Nodes (26): cacheKeyFor(), hrefFor(), MainLayout(), MenuNode, readMenuCache(), writeMenuCache(), basePath(), MenuTabs() (+18 more)

### Community 96 - ".NotFound"
Cohesion: 0.15
Nodes (19): CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult, lines (+11 more)

### Community 97 - "UiDesignerController"
Cohesion: 0.13
Nodes (22): LayoutOrError, Review, ReviewApplyRequest, SaveTemplateRequest, Sections, IReadOnlyDictionary, Body, CancellationToken (+14 more)

### Community 98 - "ScreenDesigner.tsx"
Cohesion: 0.08
Nodes (29): Preview(), Add, addRow(), camel(), Change, dropRow(), Edit, FieldsTab() (+21 more)

### Community 99 - "UiLookupRulesTests"
Cohesion: 0.07
Nodes (23): Binds, ProbeSpec, Dep, Func, GeneratedRegex, IEnumerable, IReadOnlyDictionary, IReadOnlyList (+15 more)

### Community 100 - "MetadataStore"
Cohesion: 0.13
Nodes (19): DocRow, IServiceScopeFactory, SemaphoreSlim, Snapshot, CancellationToken, DateTime, ILogger, IReadOnlyCollection (+11 more)

### Community 101 - "UserManagement.tsx"
Cohesion: 0.17
Nodes (23): DivOpt, EditTarget, emptyForm(), LocOpt, UserFormModal(), UserManagement(), api(), CompanyOpt (+15 more)

### Community 102 - "Company"
Cohesion: 0.11
Nodes (12): Branch, Guid, IReadOnlyCollection, List, Company, DateTime, Guid, ApplicationUser (+4 more)

### Community 103 - "WebAuthnController"
Cohesion: 0.18
Nodes (15): AuthenticatorAssertionRawResponse, AuthenticatorAttestationRawResponse, IFido2, AllowAnonymous, Authorize, HttpDelete, HttpGet, HttpPost (+7 more)

### Community 104 - "companies.ts"
Cohesion: 0.16
Nodes (21): CompanySwitcher(), initials(), Props, asStr(), buildRevenue(), CompanyRevenue(), api(), Company (+13 more)

### Community 105 - "compilerOptions"
Cohesion: 0.08
Nodes (24): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection, moduleResolution (+16 more)

### Community 106 - ".RegisterAsync"
Cohesion: 0.17
Nodes (11): RoleManager, Task, IIdentityService, DateTime, Guid, IJwtTokenGenerator, AuthResponse, ERPDbContext (+3 more)

### Community 107 - "AssistantController"
Cohesion: 0.18
Nodes (14): ERP.API.Ai, CancellationToken, Dictionary, HttpGet, HttpPost, IActionResult, JsonElement, List (+6 more)

### Community 108 - "Node.js"
Cohesion: 0.08
Nodes (23): API documentation, Building Node.js, Collaborator emeriti, Collaborators, Contributing to Node.js, Current and LTS releases, Current project team members, Download (+15 more)

### Community 109 - "UiFieldDef"
Cohesion: 0.17
Nodes (20): ParentField, SourceRow, SrcBuild, IReadOnlyDictionary, SrcPlan, IReadOnlyDictionary, IReadOnlyList, JsonElement (+12 more)

### Community 110 - "ERP.Application.Common.Interfaces"
Cohesion: 0.08
Nodes (13): ERP.API.Controllers, ERP.API.Metadata, ERP.API.Mcp, ERP.Identity, ERP.Persistence.Services, ERP.API.Tests, ERP.Persistence, ERP.Application.Common.Interfaces (+5 more)

### Community 111 - "Metadata-Driven UI — Plan"
Cohesion: 0.07
Nodes (27): 10. Phases, 11. Data change vs. code change, after this work, 12. Risks, 13. Decisions needed before Phase 0, 14. Lookups and dependent lists (2026-10-30), 15. A master's own lists: CHILD grids on the side rail (2026-11-03), 16. Every master on metadata (2026-11-04), 17. The pull window: Sales Invoice "Item Pull" on metadata (2026-11-04) (+19 more)

### Community 112 - "generate.mjs"
Cohesion: 0.09
Nodes (16): ALIASES, backend, HOOKS, ids, js(), lookupFor(), lookups, masterKeys (+8 more)

### Community 113 - "MCP Integration — How It Works"
Cohesion: 0.09
Nodes (20): 1. ERP‑as‑MCP‑server (`ErpMcpTools`), 2. Oracle developer MCP (`tools/oracle-mcp`), 3. The shared tool surface (used by both #1 and the in‑app chat), Configuration (`.mcp.json`), Configuration reference, File map, `IAiAssistant` — whitelisted reports, `IAiChat` — free‑form chat with *proposed* creates (+12 more)

### Community 114 - "designer.ts"
Cohesion: 0.06
Nodes (59): ProcEditor(), TableInput(), LookupWizard(), parseFilter(), KIND, ReviewDialog(), SaveTemplateDialog(), TemplatesManager() (+51 more)

### Community 115 - "compilerOptions"
Cohesion: 0.10
Nodes (20): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, moduleResolution, noEmit (+12 more)

### Community 116 - "UiController"
Cohesion: 0.20
Nodes (14): ClaimsPrincipal, PublishRequest, Authorize, CancellationToken, DateTime, HttpGet, HttpPost, IActionResult (+6 more)

### Community 117 - "chat.ts"
Cohesion: 0.17
Nodes (12): ChatErp(), api(), ChatReply, ChatTurn, confirmCreate(), ConfirmResult, CreatePlan, sendChat() (+4 more)

### Community 118 - ".SaveChangesAsync"
Cohesion: 0.10
Nodes (19): ItemSnap, DateTime, Exception, HttpPut, lines, List, net, Queue (+11 more)

### Community 119 - ".FindPart"
Cohesion: 0.12
Nodes (18): Alias, BExtra, BSection, BSlot, GenColumn, GridSlot, SqlBatch, BField (+10 more)

### Community 120 - ".Ok"
Cohesion: 0.21
Nodes (15): AddCustCompDivnDto, CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult (+7 more)

### Community 121 - "PullWindow.tsx"
Cohesion: 0.20
Nodes (21): fmt(), message(), num(), NUMERIC, PullWindow(), Row, addableRefs(), clampQty() (+13 more)

### Community 122 - "UiResolver.cs"
Cohesion: 0.11
Nodes (17): JavaScriptEncoder, JsonSerializerOptions, UiMenuLink, UiJson, ClientAction, ClientField, ClientFlag, ClientList (+9 more)

### Community 123 - "UiPublisher"
Cohesion: 0.23
Nodes (10): CancellationToken, DateTime, ILogger, IReadOnlyList, string, Task, ActiveRow, UiPublishedVersion (+2 more)

### Community 124 - "ISqlQuery"
Cohesion: 0.11
Nodes (20): CancellationToken, HttpGet, IActionResult, IWebHostEnvironment, string, Task, InvoiceReportController, CancellationToken (+12 more)

### Community 125 - "Result"
Cohesion: 0.19
Nodes (14): IRequest, CancellationToken, Guid, Task, CreateCompanyCommand, CreateCompanyCommandHandler, CreateCompanyCommandValidator, CancellationToken (+6 more)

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
Cohesion: 0.18
Nodes (8): IReadOnlyDictionary, IReadOnlySet, UiRegistry, IMemoryCache, IReadOnlyDictionary, JsonElement, CacheKey, UiResolver

### Community 130 - ".Run"
Cohesion: 0.28
Nodes (11): CancellationToken, Dictionary, Func, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult (+3 more)

### Community 131 - "IRequestHandler"
Cohesion: 0.10
Nodes (11): AbstractValidator, CreateBranchCommandHandler, CreateBranchCommandValidator, CreateCompanyCommandHandler, CreateCompanyCommandValidator, GetBranchesQueryHandler, GetCompanyByIdQueryHandler, IdentityService (+3 more)

### Community 132 - "TIDS ERP — MCP Integration"
Cohesion: 0.14
Nodes (13): 1. What it is, 2. Endpoint & URL, 3. Authentication, 4. Tools exposed, 5. Safety model, 6. Connecting a client, 7. Operations checklist, 8. Extending the tool surface (+5 more)

### Community 133 - "Screen Designer — create a screen and put it on a menu"
Cohesion: 0.06
Nodes (31): 10. Quick checklist, 1. Before you start, 2. Create the screen from a template, 2b. Design it visually (tab **Builder**), 2c. Buttons on a record (tab **Buttons**), 2d. What the screen does on save (tab **Behaviours**), 2e. Your own templates, 2f. Add a totals card (button **Totals card**) (+23 more)

### Community 134 - "ChildRowsDbTests"
Cohesion: 0.09
Nodes (23): IDisposable, OpenLine, DbFact, Dictionary, IReadOnlyDictionary, IServiceScope, ITestOutputHelper, JsonElement (+15 more)

### Community 135 - "MaterialReceiptController"
Cohesion: 0.18
Nodes (16): CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult, lines (+8 more)

### Community 136 - "UiTableDictionary"
Cohesion: 0.12
Nodes (14): CancellationToken, ConcurrentDictionary, Dictionary, IReadOnlyCollection, string, Task, TimeSpan, ColumnRow (+6 more)

### Community 137 - "listMaster"
Cohesion: 0.15
Nodes (25): ItemUomPicker(), Props, asStr(), MaterialReceipt(), money(), MrvForm(), num(), Opt (+17 more)

### Community 138 - "admin.ts"
Cohesion: 0.44
Nodes (10): AdminDashboard(), AdminUser, api(), Company, fetchAllMenus(), fetchCompanies(), fetchPermissions(), fetchUsersByCompany() (+2 more)

### Community 139 - "MenuController"
Cohesion: 0.15
Nodes (10): MenuDto, HttpGet, IActionResult, IEnumerable, Task, MenuController, MenuDto, MenuTarget (+2 more)

### Community 140 - "actions.tsx"
Cohesion: 0.10
Nodes (47): ActionCard(), ActionsTab(), Add, Edit, KINDS, PERMS, Remove, SOURCES (+39 more)

### Community 141 - "UiRequestCtx"
Cohesion: 0.15
Nodes (13): P, Column, DynamicParameters, GeneratedRegex, HashSet, IEnumerable, IReadOnlyList, List (+5 more)

### Community 142 - "ICurrentUserService"
Cohesion: 0.07
Nodes (23): ERP.Infrastructure.Services, ERP.Infrastructure, IHttpContextAccessor, CancellationToken, HttpGet, IActionResult, Task, DashboardController (+15 more)

### Community 143 - "ERP.Application.csproj"
Cohesion: 0.18
Nodes (9): AutoMapper (16.1.1), FluentValidation (12.1.1), FluentValidation.DependencyInjectionExtensions (12.1.1), Microsoft.EntityFrameworkCore (10.0.9), net10.0, MediatR (14.1.0), Microsoft.NET.Sdk, net10.0 (+1 more)

### Community 144 - ".MasterFromTable"
Cohesion: 0.19
Nodes (12): Linked, MasterFromTableRequest, Skipped, CancellationToken, GeneratedRegex, HttpPost, IActionResult, List (+4 more)

### Community 145 - "masters.tsx"
Cohesion: 0.24
Nodes (13): CONFIDENCE, done(), MastersFromTables(), problemOf(), Row, masterFromTable(), MasterFromTableResult, Confidence (+5 more)

### Community 146 - "InvoiceRefsDbTests"
Cohesion: 0.18
Nodes (13): A, Order, DbFact, Dictionary, IServiceScope, ITestOutputHelper, JsonElement, ServiceProvider (+5 more)

### Community 147 - ".Build"
Cohesion: 0.33
Nodes (6): Params, DynamicParameters, int, Sql, SqlBatch, StringBuilder

### Community 148 - "index.mjs"
Cohesion: 0.20
Nodes (4): READ_TOOLS, server, transport, WRITE_TOOL

### Community 149 - "ReviewChange"
Cohesion: 0.25
Nodes (9): bool, object, Action, BField, int, List, string, Review (+1 more)

### Community 150 - "LookupDbTests"
Cohesion: 0.17
Nodes (12): IPublisher, CancellationToken, DbFact, Dictionary, IServiceScope, ITestOutputHelper, JsonElement, List (+4 more)

### Community 151 - "ERP.slnx"
Cohesion: 0.24
Nodes (6): net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk

### Community 152 - "ERP.Modules.Sales.Infrastructure.csproj"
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

### Community 157 - "3. Phases"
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

### Community 161 - ".Part"
Cohesion: 0.25
Nodes (6): InlineData, string, UiRowKeys, Fact, UiRowKeysTests, Theory

### Community 162 - "ERP.SharedKernel"
Cohesion: 0.11
Nodes (10): ERP.SharedKernel, Entity, IEquatable, IReadOnlyCollection, List, AggregateRoot, DateTime, DomainEvent (+2 more)

### Community 163 - "ERP.Infrastructure.csproj"
Cohesion: 0.29
Nodes (6): BCrypt.Net-Next (4.2.0), Microsoft.AspNetCore.Authentication.JwtBearer (10.0.9), Serilog.AspNetCore (10.0.0), net10.0, System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk

### Community 164 - ".CheckLookupsAsync"
Cohesion: 0.12
Nodes (16): PendingProbe, ProbeCond, ScreenPlan, Exception, CancellationToken, Dictionary, Func, HashSet (+8 more)

### Community 165 - ".Create"
Cohesion: 0.16
Nodes (10): ERP.Application.Companies.Queries.GetCompanyById, ERP.Application.Companies.Commands.CreateCompany, Guid, HttpGet, HttpPost, IActionResult, Task, CompanyController (+2 more)

### Community 166 - "ERP.Identity.csproj"
Cohesion: 0.17
Nodes (10): Dapper (2.1.79), Microsoft.IdentityModel.Tokens (8.19.1), Oracle.EntityFrameworkCore (10.23.26200), net10.0, Microsoft.AspNetCore.Identity.EntityFrameworkCore (10.0.9), System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk, net10.0 (+2 more)

### Community 167 - "SalesOrderController"
Cohesion: 0.22
Nodes (12): CancellationToken, DateTime, HttpGet, HttpPost, HttpPut, IActionResult, List, Task (+4 more)

### Community 169 - "UiScreenDef"
Cohesion: 0.26
Nodes (6): CancellationToken, Task, UiDataResult, UiScreenDef, ConcurrentDictionary, UiDataGenerations

### Community 170 - "UiDataEngine"
Cohesion: 0.14
Nodes (17): ConditionalWeakTable, Action, Dictionary, Error, Func, IDictionary, IMemoryCache, int (+9 more)

### Community 171 - ".AddUiMetadata"
Cohesion: 0.40
Nodes (3): IConfiguration, IServiceCollection, MetadataServiceCollectionExtensions

### Community 172 - "DapperSqlQuery"
Cohesion: 0.23
Nodes (12): CommandDefinition, IDbConnection, IDbTransaction, CancellationToken, DataTable, ERPDbContext, Func, IReadOnlyDictionary (+4 more)

### Community 173 - "ERP.Modules.Purchase.Infrastructure.csproj"
Cohesion: 0.40
Nodes (4): net10.0, Microsoft.Extensions.Configuration.Abstractions (10.0.9), Microsoft.Extensions.DependencyInjection.Abstractions (10.0.9), Microsoft.NET.Sdk

### Community 174 - "UiLookupDef"
Cohesion: 0.21
Nodes (12): Parent, Role, UiLookupDef, UiPullRefsDef, Action, Dictionary, Func, HashSet (+4 more)

### Community 175 - "MetaGrid.tsx"
Cohesion: 0.20
Nodes (17): asStr(), csvCell(), depField(), fmt(), MetaGrid(), minWidth(), num(), NUMERIC (+9 more)

### Community 180 - "UiPullDefTests"
Cohesion: 0.16
Nodes (9): Result, Dictionary, Fact, Func, HashSet, List, string, Result (+1 more)

### Community 181 - "UiCompiler"
Cohesion: 0.09
Nodes (27): Issues, Field, Func, GeneratedRegex, HashSet, IReadOnlyDictionary, IReadOnlySet, JsonElement (+19 more)

### Community 182 - "getToken"
Cohesion: 0.12
Nodes (17): GuestOnly(), MasterFormRoute(), MasterRoute(), MaterialReceipt, MenuManagement, RequireAuth(), RequireSuperAdmin(), SalesInvoice (+9 more)

### Community 183 - ".Handle"
Cohesion: 0.31
Nodes (7): CancellationToken, Guid, Task, CreateBranchCommand, CreateBranchCommandHandler, CreateBranchCommandValidator, Guid

### Community 184 - "FavoritesController"
Cohesion: 0.27
Nodes (7): HttpDelete, HttpGet, HttpPost, IActionResult, Task, FavoritesController, PinRequest

### Community 185 - "devDependencies"
Cohesion: 0.13
Nodes (15): eslint, @eslint/js, eslint-plugin-react-refresh, devDependencies, eslint, @eslint/js, eslint-plugin-react-refresh, globals (+7 more)

### Community 187 - "menuRoutes.ts"
Cohesion: 0.18
Nodes (14): Hit, MenuSearch(), Props, MenuItem, MASTERS, MENU_ROUTES, NAME_ALIASES, nameVariants() (+6 more)

### Community 188 - "McpApiKeyMiddleware"
Cohesion: 0.32
Nodes (4): HttpContext, IApplicationBuilder, string, McpApiKeyMiddleware

### Community 189 - "ErpMcpTools"
Cohesion: 0.29
Nodes (6): Description, McpServerTool, CancellationToken, JsonElement, Task, ErpMcpTools

### Community 190 - ".MapResult"
Cohesion: 0.17
Nodes (10): ActionResult, ERP.Application.Branches.Queries.GetBranches, ERP.Application.Branches.Commands.CreateBranch, ISender, ApiControllerBase, HttpGet, HttpPost, IActionResult (+2 more)

### Community 191 - "OracleClobParameter"
Cohesion: 0.33
Nodes (4): ICustomQueryParameter, IDbCommand, string, OracleClobParameter

### Community 192 - "Branch"
Cohesion: 0.12
Nodes (6): ApplicationUser, AuditableEntity, Branch, Company, IdentityUser, IMultiTenant

### Community 193 - "AdminController"
Cohesion: 0.33
Nodes (7): HttpGet, HttpPost, IActionResult, List, Task, AdminController, SavePermissionsRequest

### Community 194 - "registry.ts"
Cohesion: 0.13
Nodes (19): PullWindowRefs, FieldType, FormAction, GridConfig, LookupLoadOpts, MasterColumnConfig, MasterConfig, MasterFieldConfig (+11 more)

### Community 197 - "assistant.ts"
Cohesion: 0.62
Nodes (5): AskErp(), api(), askErp(), AskResult, fetchSuggestions()

### Community 198 - "ERP.Contracts"
Cohesion: 0.16
Nodes (13): ERP.Contracts, CancellationToken, IReadOnlyList, Task, GetBranchesQuery, GetBranchesQueryHandler, LoginRequest, RefreshTokenRequest (+5 more)

### Community 199 - "JwtTokenGenerator"
Cohesion: 0.25
Nodes (6): ERP.Infrastructure.Security, DateTime, Guid, string, JwtSettings, JwtTokenGenerator

### Community 202 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, preview, test

### Community 203 - "ERP.API.Tests.csproj"
Cohesion: 0.33
Nodes (5): Microsoft.NET.Test.Sdk (17.14.1), xunit (2.9.3), xunit.runner.visualstudio (3.1.4), net10.0, Microsoft.NET.Sdk

### Community 204 - "IAuthService"
Cohesion: 0.17
Nodes (11): AdmLoginRequest, AllowAnonymous, CancellationToken, HttpPost, IActionResult, Task, AdmLoginRequest, AuthController (+3 more)

### Community 205 - "dashboard.ts"
Cohesion: 0.17
Nodes (11): Dashboard(), DashboardCharts, DIST_COLORS, pct(), api(), DashboardSummary, DistributionSlice, fetchDashboard() (+3 more)

### Community 206 - "frontend/package.json"
Cohesion: 0.40
Nodes (4): name, private, type, version

### Community 207 - "CompaniesController"
Cohesion: 0.36
Nodes (7): CancellationToken, HttpGet, HttpPost, IActionResult, Task, CompaniesController, SelectCompanyRequest

### Community 214 - ".CheckLookupChainsAsync"
Cohesion: 0.17
Nodes (10): Errors, LookupRow, CancellationToken, Dictionary, IReadOnlyList, List, Lookup, Task (+2 more)

### Community 215 - ".Eval"
Cohesion: 0.32
Nodes (4): Func, IReadOnlySet, JsonElement, UiLogic

### Community 217 - ".AddSalesModule"
Cohesion: 0.33
Nodes (4): ERP.Modules.Sales.Infrastructure, IConfiguration, IServiceCollection, DependencyInjection

### Community 219 - ".AddPurchaseModule"
Cohesion: 0.33
Nodes (4): ERP.Modules.Purchase.Infrastructure, IConfiguration, IServiceCollection, DependencyInjection

### Community 227 - "ERP.Application"
Cohesion: 0.40
Nodes (3): ERP.Application, IServiceCollection, DependencyInjection

### Community 229 - ".AddPersistence"
Cohesion: 0.50
Nodes (3): IConfiguration, IServiceCollection, DependencyInjection

## Knowledge Gaps
- **944 isolated node(s):** `node`, `ORACLE_USER`, `ORACLE_PASSWORD`, `ORACLE_CONNECT`, `ORACLE_MCP_ALLOW_WRITES` (+939 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **55 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ERPDbContext` connect `ERPDbContext` to `ERPDbContext`, `MaterialReceiptController`, `MenuController`, `ICurrentUserService`, `SalesOrderController`, `UiDataEngine`, `OmArea`, `OmCustGroup`, `InvoiceController`, `OmCustGroupType`, `OmReason`, `CompaniesController`, `IApplicationDbContext`, `OtCustSaleRetItem`, `MasterController`, `OmPriceList`, `OtSoItem`, `MasterMcpService`, `UiDesignerController`, `.NotFound`, `Company`, `FmMainSub`, `FmSubAccount`, `OmCustCreditDiv`, `OmItemGroup`, `OmItemSubGroup`, `OmSalesmanCompDivn`, `OmSuppCategory`, `ERP.Application.Common.Interfaces`, `OmSuppItem`, `OmUom`, `OtCustSaleRetHead`, `OtGrHead`, `OtGrItem`, `UiController`, `OtInvoiceItem`, `.SaveChangesAsync`, `.Ok`, `UiPublisher`, `ISqlQuery`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._
- **Why does `ERP.Application.Common.Interfaces` connect `ERP.Application.Common.Interfaces` to `.NotFound`, `ERP.Contracts`, `SalesOrderController`, `JwtTokenGenerator`, `MenusController`, `.RegisterAsync`, `AssistantController`, `MenuController`, `AiAssistant`, `IAuthService`, `UiFieldError`, `IApplicationDbContext`, `ICurrentUserService`, `.SaveChangesAsync`, `.Handle`, `ISqlQuery`, `Result`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Why does `UiDataEngine` connect `UiDataEngine` to `.Run`, `.CheckLookupsAsync`, `UiDesignerController`, `UiScreenDef`, `UiFieldDef`, `ERP.Application.Common.Interfaces`, `UiRequestCtx`, `ERPDbContext`, `ISqlQuery`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **What connects `node`, `ORACLE_USER`, `ORACLE_PASSWORD` to the rest of the system?**
  _944 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ERPDbContext` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
- **Should `TIDS_ERP_WEB/frontend/src/components/Login.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._
- **Should `lookup.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09176788124156546 - nodes in this community are weakly interconnected._