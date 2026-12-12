# Graph Report - hungry-galileo-5a19e7  (2026-12-12)

## Corpus Check
- 394 files · ~532,726 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 4063 nodes · 9006 edges · 232 communities (191 shown, 41 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 500 edges (avg confidence: 0.79)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b2c1d95a`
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
- .Ok
- UiDesignerController
- MenusController
- pull.tsx
- 4. The waves: module by module
- MenuTabs.tsx
- AiAssistant
- SalesReturn.tsx
- .SaveChangesAsync
- IApplicationDbContext
- master.ts
- getToken
- MasterController
- dependencies
- ERPDbContext
- AiChat
- MasterPage.tsx
- menus.ts
- UiDesignerController
- frontend/src/components/Login.tsx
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
- ERP.SharedKernel
- WebAuthnController
- companies.ts
- compilerOptions
- .RegisterAsync
- AssistantController
- Node.js
- UiDefinition.cs
- ERP.Application.Common.Interfaces
- Metadata-Driven UI — Plan
- generate.mjs
- MCP Integration — How It Works
- designer.ts
- compilerOptions
- UiController
- chat.ts
- UiFieldError
- adapter.ts
- SalesMastersController
- PullWindow.tsx
- UiResolver.cs
- UiPublisher
- ISqlQuery
- .Handle
- http
- Part 2 — Config-driven Master Screens (built this session)
- oracle-mcp/package.json
- UsersController
- .Run
- IRequestHandler
- TIDS ERP — MCP Integration
- Screen Designer — create a screen and put it on a menu
- ChildRowsDbTests
- SalesOrderController
- UiTableDictionary
- MaterialReceipt.tsx
- admin.ts
- MenuController
- actions.tsx
- ICurrentUserService
- JwtTokenGenerator
- ERP.Application.csproj
- .MasterFromTable
- masters.tsx
- InvoiceRefsDbTests
- .Add
- index.mjs
- ReviewChange
- LookupDbTests
- ERP.Modules.Purchase.Application.csproj
- ERP.Modules.Sales.Infrastructure.csproj
- extract-registry.mjs
- ERP.slnx
- .Update
- ERP.API.csproj
- 3. Phases
- MetadataPoller
- strip_identity_column.py
- tids-oracle
- .Part
- Entity
- ERP.Infrastructure.csproj
- itemList.ts
- src/ERP.Contracts/AuthContracts.cs
- ERP.Identity.csproj
- UiLookupDef
- ValueObject
- UiDataEngine
- .RoleRefRx
- .AddUiMetadata
- menuRoutes.ts
- ERP.Modules.Purchase.Infrastructure.csproj
- AuthService
- MetaGrid.tsx
- Workflow: graphify
- React + TypeScript + Vite
- frontend/src/vite-env.d.ts
- tsconfig.json
- UiPullDefTests
- UiCompiler
- ScreenRoutes.tsx
- FmMainAccount
- ControllerBase
- devDependencies
- OmCity
- lookups.ts
- McpApiKeyMiddleware
- ErpMcpTools
- .MapResult
- OracleClobParameter
- Branch
- MasterApi
- children.ts
- UiRegistry
- OmTxnDivision
- Result
- GetBranchesQueryHandler
- .Flatten
- OtSoHead
- formChanged
- scripts
- ERP.API.Tests.csproj
- IAuthService
- dashboard.ts
- frontend/package.json
- CompaniesController
- FmMainSub
- eslint-plugin-react-hooks
- @types/react
- typescript
- typescript-eslint
- @vitejs/plugin-react
- AdminController
- FmSubAccount
- OmCustComp
- src/ERP.API/Program.cs
- OmItemType
- OmItemUom
- npm
- npx
- rules/graphify.md
- CLAUDE.md
- corepack
- logic.ts
- OmPriceList
- menuIcons.ts
- t
- OmItemSubType

## God Nodes (most connected - your core abstractions)
1. `Node.js Changelog` - 315 edges
2. `ERPDbContext` - 110 edges
3. `ERP.Domain.Entities` - 101 edges
4. `UiDataEngine` - 66 edges
5. `InvoiceController` - 51 edges
6. `ERP.Application.Common.Interfaces` - 51 edges
7. `UiCompiler` - 50 edges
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

## Communities (232 total, 41 thin omitted)

### Community 0 - "ERPDbContext"
Cohesion: 0.14
Nodes (7): AggregateRoot, AuditableEntity, IMultiTenant, Entity, ERPDbContext, IApplicationDbContext, IdentityDbContext

### Community 1 - "TIDS_ERP_WEB/frontend/src/components/Login.tsx"
Cohesion: 0.10
Nodes (13): [error, setError], handleSubmit(), [loading, setLoading], [password, setPassword], passwordError, [remember, setRemember], [showPass, setShowPass], [success, setSuccess] (+5 more)

### Community 2 - "lookup.tsx"
Cohesion: 0.08
Nodes (36): DepRow, DISPLAYS, FillAdder(), FillRow, Filter, FilterEntry, ITEM_COLS, LookupLinks() (+28 more)

### Community 3 - "AuthService"
Cohesion: 0.20
Nodes (5): AdmLoginRequest, AuthController, GeneratePasswordRequest, AuthService, IAuthService

### Community 4 - "SalesInvoice.tsx"
Cohesion: 0.06
Nodes (77): ItemUomPicker(), Props, asStr(), creditLimitOf(), CSV_COLS, csvCell(), DATE_PRESETS, DateFilterModal() (+69 more)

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
Cohesion: 0.10
Nodes (22): guessLabel(), Add, bySeq(), Drag, Edit, isAudit(), keyOf(), ListSource() (+14 more)

### Community 13 - "TIDS_ERP_WEB/frontend/src/components/Dashboard.tsx"
Cohesion: 0.50
Nodes (3): data, Icon, stats

### Community 70 - "Node.js Changelog"
Cohesion: 0.01
Nodes (315): 2009.06.11, Version 0.0.3, 2009.06.13, Version 0.0.4, 2009.06.18, Version 0.0.5, 2009.06.24, Version 0.0.6, 2009.06.30, Version 0.1.0, 2009.07.27, Version 0.1.1, 2009.08.01, Version 0.1.2, 2009.08.06, Version 0.1.3 (+307 more)

### Community 71 - ".Ok"
Cohesion: 0.10
Nodes (28): ItemSnap, CancellationToken, DateTime, Exception, HttpDelete, HttpGet, HttpPost, HttpPut (+20 more)

### Community 72 - "UiDesignerController"
Cohesion: 0.13
Nodes (20): Deps, FkInfo, Id, LookupTestRequest, Param, CancellationToken, Column, Dictionary (+12 more)

### Community 73 - "MenusController"
Cohesion: 0.13
Nodes (19): Authorize, HttpGet, HttpPost, HttpPut, IActionResult, List, string, Task (+11 more)

### Community 74 - "pull.tsx"
Cohesion: 0.13
Nodes (29): Fold(), Segment(), TextIn(), Toggle(), field(), bySeq(), extrasOf(), guessParams() (+21 more)

### Community 75 - "4. The waves: module by module"
Cohesion: 0.09
Nodes (21): 1. Where we are, 2. How each module is done, 3. Foundations: engine work that unblocks whole modules, 4. The waves: module by module, 5. Decisions needed, 6. Risks, 7. Tracking, Appendix A — Legacy forms with no metadata screen yet (+13 more)

### Community 76 - "MenuTabs.tsx"
Cohesion: 0.18
Nodes (24): Pane, restore(), ROOT_ROUTE, TabsState, TabView, useMenuTabs(), TabContext, closeTab() (+16 more)

### Community 77 - "AiAssistant"
Cohesion: 0.26
Nodes (12): CancellationToken, IConfiguration, IHttpClientFactory, ILogger, IReadOnlyList, List, Task, AiAssistant (+4 more)

### Community 78 - "SalesReturn.tsx"
Cohesion: 0.08
Nodes (48): asStr(), csvCell(), DATE_PRESETS, DateFilterModal(), DatePreset, dateRangeFor(), emptyHeader(), formatPrettyDate() (+40 more)

### Community 79 - ".SaveChangesAsync"
Cohesion: 0.15
Nodes (18): CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult, lines (+10 more)

### Community 80 - "IApplicationDbContext"
Cohesion: 0.04
Nodes (34): DbSet, IApplicationDbContext, AdmClient, AdmClientMenu, AdmCompanyMenu, AdmGroup, DateTime, AdmGroupMenu (+26 more)

### Community 81 - "master.ts"
Cohesion: 0.09
Nodes (49): MasterPage(), asNum(), asStr(), CustomerCompanies(), KEY_FIELDS, MOVED, Nav, NAV_META (+41 more)

### Community 82 - "getToken"
Cohesion: 0.62
Nodes (5): AskErp(), api(), askErp(), AskResult, fetchSuggestions()

### Community 83 - "MasterController"
Cohesion: 0.12
Nodes (20): char, hasMore, Label, rows, SaveError, Dictionary, Field, HttpDelete (+12 more)

### Community 84 - "dependencies"
Cohesion: 0.13
Nodes (15): dependencies, lucide-react, react, react-dom, react-router-dom, recharts, tailwindcss, @tailwindcss/vite (+7 more)

### Community 85 - "ERPDbContext"
Cohesion: 0.02
Nodes (105): ERP.Domain.Entities, IdentityRole, ModelBuilder, DateTime, FmCurrency, DateTime, FmDepartment, DateTime (+97 more)

### Community 86 - "AiChat"
Cohesion: 0.10
Nodes (21): Call, message, CancellationToken, Dictionary, IConfiguration, IHttpClientFactory, ILogger, int (+13 more)

### Community 87 - "MasterPage.tsx"
Cohesion: 0.13
Nodes (21): asStr(), Cell(), FieldInput(), Lines, RAIL_TINTS, PullWindowRefs, FormAction, GridConfig (+13 more)

### Community 88 - "menus.ts"
Cohesion: 0.14
Nodes (34): blank(), MenuEntryForm(), Props, toOptions(), emptyPerm(), MenuManagement(), PERM_FIELDS, PermKey (+26 more)

### Community 89 - "UiDesignerController"
Cohesion: 0.07
Nodes (35): Alias, BExtra, BSection, BSlot, GenColumn, GridSlot, JsonNode, SqlBatch (+27 more)

### Community 90 - "frontend/src/components/Login.tsx"
Cohesion: 0.15
Nodes (20): App(), ProfileDialog(), Props, clearRememberedUser(), getRememberedUser(), setRememberedUser(), api(), b64ToBuf() (+12 more)

### Community 91 - "SalesOrder.tsx"
Cohesion: 0.12
Nodes (34): asStr(), creditLimitOf(), CSV_COLS, csvCell(), htmlEsc(), InlineSoTax(), money(), num() (+26 more)

### Community 92 - "behaviours.tsx"
Cohesion: 0.18
Nodes (16): Add, B, BehavioursTab(), byColumn(), colOpts(), Ctx, Edit, fieldOpts() (+8 more)

### Community 93 - "MasterMcpService"
Cohesion: 0.13
Nodes (16): Dictionary, IReadOnlyList, JsonElement, List, ok, PropertyInfo, result, Task (+8 more)

### Community 94 - "UiDesignerController"
Cohesion: 0.12
Nodes (21): GenerateRequest, RowRequest, CancellationToken, Dictionary, DynamicParameters, GenFk, HttpDelete, HttpGet (+13 more)

### Community 95 - "frontend/src/components/MainLayout.tsx"
Cohesion: 0.10
Nodes (36): GuestOnly(), RequireAuth(), cacheKeyFor(), hrefFor(), MainLayout(), MenuNode, readMenuCache(), writeMenuCache() (+28 more)

### Community 96 - ".NotFound"
Cohesion: 0.15
Nodes (19): CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult, lines (+11 more)

### Community 97 - "UiDesignerController"
Cohesion: 0.13
Nodes (22): LayoutOrError, Review, ReviewApplyRequest, SaveTemplateRequest, Sections, List, Body, CancellationToken (+14 more)

### Community 98 - "ScreenDesigner.tsx"
Cohesion: 0.08
Nodes (27): Add, addRow(), camel(), Change, dropRow(), Edit, FieldsTab(), GROUPS (+19 more)

### Community 99 - "UiLookupRulesTests"
Cohesion: 0.17
Nodes (3): Fact, IReadOnlyDictionary, UiLookupRulesTests

### Community 100 - "MetadataStore"
Cohesion: 0.09
Nodes (22): DocRow, IServiceScopeFactory, JavaScriptEncoder, JsonSerializerOptions, SemaphoreSlim, Snapshot, CancellationToken, DateTime (+14 more)

### Community 101 - "UserManagement.tsx"
Cohesion: 0.17
Nodes (23): DivOpt, EditTarget, emptyForm(), LocOpt, UserFormModal(), UserManagement(), api(), CompanyOpt (+15 more)

### Community 102 - "ERP.SharedKernel"
Cohesion: 0.06
Nodes (21): ERP.Application.Companies.Queries.GetCompanyById, ERP.Application.Companies.Commands.CreateCompany, ERP.Application.Branches.Queries.GetBranches, ERP.SharedKernel, ERP.Application.Branches.Commands.CreateBranch, ERP.Contracts, CompanyController, Branch (+13 more)

### Community 103 - "WebAuthnController"
Cohesion: 0.06
Nodes (37): AdmLoginRequest, AuthenticatorAssertionRawResponse, AuthenticatorAttestationRawResponse, IFido2, AllowAnonymous, CancellationToken, HttpPost, IActionResult (+29 more)

### Community 104 - "companies.ts"
Cohesion: 0.16
Nodes (21): CompanySwitcher(), initials(), Props, asStr(), buildRevenue(), CompanyRevenue(), api(), Company (+13 more)

### Community 105 - "compilerOptions"
Cohesion: 0.08
Nodes (24): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection, moduleResolution (+16 more)

### Community 106 - ".RegisterAsync"
Cohesion: 0.21
Nodes (8): RoleManager, DateTime, Guid, IJwtTokenGenerator, ERPDbContext, Task, IdentityService, UserManager

### Community 107 - "AssistantController"
Cohesion: 0.18
Nodes (14): ERP.API.Ai, CancellationToken, Dictionary, HttpGet, HttpPost, IActionResult, JsonElement, List (+6 more)

### Community 108 - "Node.js"
Cohesion: 0.08
Nodes (23): API documentation, Building Node.js, Collaborator emeriti, Collaborators, Contributing to Node.js, Current and LTS releases, Current project team members, Download (+15 more)

### Community 109 - "UiDefinition.cs"
Cohesion: 0.19
Nodes (20): ParentField, SourceRow, SrcBuild, IReadOnlyDictionary, SrcPlan, IReadOnlyDictionary, IReadOnlyList, JsonElement (+12 more)

### Community 110 - "ERP.Application.Common.Interfaces"
Cohesion: 0.06
Nodes (21): ERP.API.Controllers, ERP.API.Metadata, ERP.API.Mcp, ERP.Identity, ERP.Persistence.Services, ERP.API.Tests, ERP.Persistence, ERP.Application.Common.Interfaces (+13 more)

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
Nodes (61): ProcEditor(), TableInput(), KIND, ReviewDialog(), SaveTemplateDialog(), TemplatesManager(), HistoryTab(), MenusTab() (+53 more)

### Community 115 - "compilerOptions"
Cohesion: 0.10
Nodes (20): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, moduleResolution, noEmit (+12 more)

### Community 116 - "UiController"
Cohesion: 0.13
Nodes (22): ClaimsPrincipal, PublishRequest, Authorize, CancellationToken, DateTime, HttpGet, HttpPost, IActionResult (+14 more)

### Community 117 - "chat.ts"
Cohesion: 0.17
Nodes (12): ChatErp(), api(), ChatReply, ChatTurn, confirmCreate(), ConfirmResult, CreatePlan, sendChat() (+4 more)

### Community 118 - "UiFieldError"
Cohesion: 0.06
Nodes (47): Fields, Action, Func, GeneratedRegex, HashSet, IDictionary, IEnumerable, IReadOnlyDictionary (+39 more)

### Community 119 - "adapter.ts"
Cohesion: 0.11
Nodes (25): MetaFormRoute(), MetaListRoute(), useScreen(), MasterPage, FieldType, MasterColumnConfig, seed(), today() (+17 more)

### Community 120 - "SalesMastersController"
Cohesion: 0.21
Nodes (15): AddCustCompDivnDto, CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult (+7 more)

### Community 121 - "PullWindow.tsx"
Cohesion: 0.19
Nodes (22): fmt(), message(), num(), NUMERIC, PullWindow(), Row, addableRefs(), clampQty() (+14 more)

### Community 122 - "UiResolver.cs"
Cohesion: 0.11
Nodes (19): UiMenuLink, IMemoryCache, IReadOnlyDictionary, JsonElement, CacheKey, ClientAction, ClientField, ClientFlag (+11 more)

### Community 124 - "ISqlQuery"
Cohesion: 0.09
Nodes (22): ControllerBase, MenuController, CancellationToken, HttpGet, IActionResult, IWebHostEnvironment, string, Task (+14 more)

### Community 125 - ".Handle"
Cohesion: 0.22
Nodes (9): AbstractValidator, CreateBranchCommandValidator, CreateCompanyCommandValidator, CancellationToken, Guid, Task, CreateCompanyCommand, CreateCompanyCommandHandler (+1 more)

### Community 126 - "http"
Cohesion: 0.13
Nodes (15): ASPNETCORE_ENVIRONMENT, applicationUrl, commandName, dotnetRunMessages, environmentVariables, launchBrowser, applicationUrl, commandName (+7 more)

### Community 127 - "Part 2 — Config-driven Master Screens (built this session)"
Cohesion: 0.13
Nodes (14): 1.1 Data model, 1.2 Backend — resolving a user's menus, 1.3 Frontend — rendering the sidebar, 1.4 Menu → page resolution, 2.1 The problem, 2.2 The solution — one engine, config per master, 2.3 Backend, 2.4 Frontend (+6 more)

### Community 128 - "oracle-mcp/package.json"
Cohesion: 0.13
Nodes (14): @modelcontextprotocol/sdk, oracledb, bin, tids-oracle-mcp, dependencies, @modelcontextprotocol/sdk, oracledb, description (+6 more)

### Community 129 - "UsersController"
Cohesion: 0.20
Nodes (11): DateTime, HttpGet, HttpPost, HttpPut, IActionResult, List, Task, DivisionDto (+3 more)

### Community 130 - ".Run"
Cohesion: 0.28
Nodes (11): CancellationToken, Dictionary, Func, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult (+3 more)

### Community 131 - "IRequestHandler"
Cohesion: 0.11
Nodes (8): CreateBranchCommandHandler, CreateCompanyCommandHandler, GetBranchesQueryHandler, GetCompanyByIdQueryHandler, IdentityService, IIdentityService, IRequestHandler, Result

### Community 132 - "TIDS ERP — MCP Integration"
Cohesion: 0.14
Nodes (13): 1. What it is, 2. Endpoint & URL, 3. Authentication, 4. Tools exposed, 5. Safety model, 6. Connecting a client, 7. Operations checklist, 8. Extending the tool surface (+5 more)

### Community 133 - "Screen Designer — create a screen and put it on a menu"
Cohesion: 0.06
Nodes (32): 10. Quick checklist, 1. Before you start, 2. Create the screen from a template, 2b. Design it visually (tab **Builder**), 2c. Buttons on a record (tab **Buttons**), 2d. What the screen does on save (tab **Behaviours**), 2e. Your own templates, 2f. Add a totals card (button **Totals card**) (+24 more)

### Community 134 - "ChildRowsDbTests"
Cohesion: 0.18
Nodes (11): DbFact, Dictionary, IServiceScope, ITestOutputHelper, JsonElement, List, ServiceProvider, string (+3 more)

### Community 135 - "SalesOrderController"
Cohesion: 0.22
Nodes (12): CancellationToken, DateTime, HttpGet, HttpPost, HttpPut, IActionResult, List, Task (+4 more)

### Community 136 - "UiTableDictionary"
Cohesion: 0.12
Nodes (14): CancellationToken, ConcurrentDictionary, Dictionary, IReadOnlyCollection, string, Task, TimeSpan, ColumnRow (+6 more)

### Community 137 - "MaterialReceipt.tsx"
Cohesion: 0.18
Nodes (21): asStr(), MaterialReceipt(), money(), MrvForm(), num(), Opt, today(), api() (+13 more)

### Community 138 - "admin.ts"
Cohesion: 0.44
Nodes (10): AdminDashboard(), AdminUser, api(), Company, fetchAllMenus(), fetchCompanies(), fetchPermissions(), fetchUsersByCompany() (+2 more)

### Community 139 - "MenuController"
Cohesion: 0.20
Nodes (8): MenuDto, HttpGet, IActionResult, IEnumerable, Task, MenuController, MenuDto, MenuTarget

### Community 140 - "actions.tsx"
Cohesion: 0.10
Nodes (50): ActionCard(), ActionsTab(), Add, Edit, KINDS, PERMS, Remove, SOURCES (+42 more)

### Community 141 - "ICurrentUserService"
Cohesion: 0.09
Nodes (23): IDisposable, Invoice, OpenLine, DbFact, Dictionary, IServiceScope, ITestOutputHelper, JsonElement (+15 more)

### Community 142 - "JwtTokenGenerator"
Cohesion: 0.25
Nodes (6): ERP.Infrastructure.Security, DateTime, Guid, string, JwtSettings, JwtTokenGenerator

### Community 143 - "ERP.Application.csproj"
Cohesion: 0.18
Nodes (9): AutoMapper (16.1.1), FluentValidation (12.1.1), FluentValidation.DependencyInjectionExtensions (12.1.1), Microsoft.EntityFrameworkCore (10.0.9), net10.0, MediatR (14.1.0), Microsoft.NET.Sdk, net10.0 (+1 more)

### Community 144 - ".MasterFromTable"
Cohesion: 0.19
Nodes (12): Linked, MasterFromTableRequest, Skipped, CancellationToken, GeneratedRegex, HttpPost, IActionResult, List (+4 more)

### Community 145 - "masters.tsx"
Cohesion: 0.23
Nodes (13): Modal(), CONFIDENCE, done(), MastersFromTables(), problemOf(), Row, MasterFromTableResult, Confidence (+5 more)

### Community 146 - "InvoiceRefsDbTests"
Cohesion: 0.19
Nodes (12): Order, DbFact, Dictionary, IServiceScope, ITestOutputHelper, JsonElement, ServiceProvider, string (+4 more)

### Community 147 - ".Add"
Cohesion: 0.25
Nodes (7): Params, DynamicParameters, int, IReadOnlyDictionary, Sql, SqlBatch, StringBuilder

### Community 148 - "index.mjs"
Cohesion: 0.20
Nodes (4): READ_TOOLS, server, transport, WRITE_TOOL

### Community 149 - "ReviewChange"
Cohesion: 0.25
Nodes (9): bool, object, Action, BField, int, List, string, Review (+1 more)

### Community 150 - "LookupDbTests"
Cohesion: 0.16
Nodes (12): IPublisher, CancellationToken, DbFact, Dictionary, IServiceScope, ITestOutputHelper, JsonElement, List (+4 more)

### Community 151 - "ERP.Modules.Purchase.Application.csproj"
Cohesion: 0.24
Nodes (6): net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk

### Community 152 - "ERP.Modules.Sales.Infrastructure.csproj"
Cohesion: 0.14
Nodes (10): net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.Extensions.Configuration.Abstractions (10.0.9), Microsoft.Extensions.DependencyInjection.Abstractions (10.0.9), Microsoft.NET.Sdk (+2 more)

### Community 153 - "extract-registry.mjs"
Cohesion: 0.22
Nodes (8): entry, esbuild, file, iconImport, icons, masters, root, stubs

### Community 154 - "ERP.slnx"
Cohesion: 0.29
Nodes (5): net10.0, MediatR (14.1.0), Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk

### Community 155 - ".Update"
Cohesion: 0.20
Nodes (11): BPlan, GeneratedRegex, Regex, CancellationToken, HttpGet, HttpPost, IActionResult, Task (+3 more)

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
Nodes (6): string, UiRowKeys, Fact, InlineData, Theory, UiRowKeysTests

### Community 162 - "Entity"
Cohesion: 0.12
Nodes (9): Entity, IEquatable, IReadOnlyCollection, List, AggregateRoot, DateTime, DomainEvent, IDomainEvent (+1 more)

### Community 163 - "ERP.Infrastructure.csproj"
Cohesion: 0.29
Nodes (6): BCrypt.Net-Next (4.2.0), Microsoft.AspNetCore.Authentication.JwtBearer (10.0.9), Serilog.AspNetCore (10.0.0), net10.0, System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk

### Community 164 - "itemList.ts"
Cohesion: 0.39
Nodes (6): UiOption, itemCols, itemHits(), itemListIssues(), itemParams(), PICKER_COLS

### Community 165 - "src/ERP.Contracts/AuthContracts.cs"
Cohesion: 0.25
Nodes (7): Task, IIdentityService, AuthResponse, LoginRequest, RefreshTokenRequest, RegisterRequest, UserDto

### Community 166 - "ERP.Identity.csproj"
Cohesion: 0.17
Nodes (10): Dapper (2.1.79), Microsoft.IdentityModel.Tokens (8.19.1), Oracle.EntityFrameworkCore (10.23.26200), net10.0, Microsoft.AspNetCore.Identity.EntityFrameworkCore (10.0.9), System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk, net10.0 (+2 more)

### Community 167 - "UiLookupDef"
Cohesion: 0.11
Nodes (15): Binds, ProbeSpec, ConcurrentDictionary, GeneratedRegex, IEnumerable, IReadOnlySet, KeyValuePair, Regex (+7 more)

### Community 168 - "ValueObject"
Cohesion: 0.23
Nodes (12): CommandDefinition, IDbConnection, IDbTransaction, CancellationToken, DataTable, ERPDbContext, Func, IReadOnlyDictionary (+4 more)

### Community 169 - "UiDataEngine"
Cohesion: 0.12
Nodes (16): PendingProbe, ProbeCond, ScreenPlan, Exception, CancellationToken, Dictionary, Func, HashSet (+8 more)

### Community 170 - ".RoleRefRx"
Cohesion: 0.17
Nodes (9): ConditionalWeakTable, IMemoryCache, int, long, string, TimeSpan, ScreenPlan, UiDataEngine (+1 more)

### Community 171 - ".AddUiMetadata"
Cohesion: 0.40
Nodes (3): IConfiguration, IServiceCollection, MetadataServiceCollectionExtensions

### Community 172 - "menuRoutes.ts"
Cohesion: 0.22
Nodes (8): Column, DynamicParameters, HashSet, IDictionary, IReadOnlyList, List, SrcPlan, Value

### Community 173 - "ERP.Modules.Purchase.Infrastructure.csproj"
Cohesion: 0.40
Nodes (4): net10.0, Microsoft.Extensions.Configuration.Abstractions (10.0.9), Microsoft.Extensions.DependencyInjection.Abstractions (10.0.9), Microsoft.NET.Sdk

### Community 174 - "AuthService"
Cohesion: 0.14
Nodes (11): LookupRow, CancellationToken, Dictionary, Errors, IReadOnlyList, List, Lookup, Task (+3 more)

### Community 175 - "MetaGrid.tsx"
Cohesion: 0.21
Nodes (16): asStr(), csvCell(), depField(), fmt(), MetaGrid(), minWidth(), num(), NUMERIC (+8 more)

### Community 180 - "UiPullDefTests"
Cohesion: 0.06
Nodes (33): Parent, Role, Result, UiLookupDef, UiPullDef, UiPullRefsDef, Errors, IReadOnlyDictionary (+25 more)

### Community 181 - "UiCompiler"
Cohesion: 0.10
Nodes (25): Issues, Field, GeneratedRegex, HashSet, IReadOnlyDictionary, IReadOnlySet, JsonElement, long (+17 more)

### Community 182 - "ScreenRoutes.tsx"
Cohesion: 0.22
Nodes (6): A, Func, Func, IReadOnlySet, JsonElement, UiLogic

### Community 183 - "FmMainAccount"
Cohesion: 0.21
Nodes (8): P, Action, GeneratedRegex, IEnumerable, Regex, UiRequestCtx, Varying, Where

### Community 184 - "ControllerBase"
Cohesion: 0.12
Nodes (14): CancellationToken, HttpGet, IActionResult, Task, DashboardController, HttpDelete, HttpGet, HttpPost (+6 more)

### Community 185 - "devDependencies"
Cohesion: 0.13
Nodes (15): eslint, @eslint/js, eslint-plugin-react-refresh, devDependencies, eslint, @eslint/js, eslint-plugin-react-refresh, globals (+7 more)

### Community 186 - "OmCity"
Cohesion: 0.17
Nodes (8): Dep, Func, Func, IReadOnlyDictionary, IReadOnlyList, JsonElement, Dep, IReadOnlyList

### Community 187 - "lookups.ts"
Cohesion: 0.23
Nodes (17): emptyForm(), groupFields(), MasterForm(), routesFor(), applyChange(), applyFill(), asText(), depKey() (+9 more)

### Community 188 - "McpApiKeyMiddleware"
Cohesion: 0.32
Nodes (4): HttpContext, IApplicationBuilder, string, McpApiKeyMiddleware

### Community 189 - "ErpMcpTools"
Cohesion: 0.29
Nodes (6): Description, McpServerTool, CancellationToken, JsonElement, Task, ErpMcpTools

### Community 190 - ".MapResult"
Cohesion: 0.11
Nodes (17): ActionResult, ISender, ApiControllerBase, HttpGet, HttpPost, IActionResult, Task, BranchController (+9 more)

### Community 191 - "OracleClobParameter"
Cohesion: 0.33
Nodes (4): ICustomQueryParameter, IDbCommand, string, OracleClobParameter

### Community 192 - "Branch"
Cohesion: 0.12
Nodes (6): ApplicationUser, AuditableEntity, Branch, Company, IdentityUser, IMultiTenant

### Community 194 - "children.ts"
Cohesion: 0.27
Nodes (4): CancellationToken, JsonElement, Task, UiDataResult

### Community 195 - "UiRegistry"
Cohesion: 0.40
Nodes (3): IReadOnlyDictionary, IReadOnlySet, UiRegistry

### Community 196 - "OmTxnDivision"
Cohesion: 0.31
Nodes (7): CancellationToken, Guid, Task, CreateBranchCommand, CreateBranchCommandHandler, CreateBranchCommandValidator, Guid

### Community 197 - "Result"
Cohesion: 0.22
Nodes (14): IRequest, CancellationToken, IReadOnlyList, Task, GetBranchesQuery, GetBranchesQueryHandler, CancellationToken, Task (+6 more)

### Community 198 - "GetBranchesQueryHandler"
Cohesion: 0.39
Nodes (3): Dictionary, Error, Values

### Community 199 - ".Flatten"
Cohesion: 0.33
Nodes (4): ERP.Modules.Sales.Infrastructure, IConfiguration, IServiceCollection, DependencyInjection

### Community 200 - "OtSoHead"
Cohesion: 0.33
Nodes (4): ERP.Modules.Purchase.Infrastructure, IConfiguration, IServiceCollection, DependencyInjection

### Community 201 - "formChanged"
Cohesion: 0.53
Nodes (4): blank(), formChanged(), isObject(), loaded

### Community 202 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, preview, test

### Community 203 - "ERP.API.Tests.csproj"
Cohesion: 0.33
Nodes (5): Microsoft.NET.Test.Sdk (17.14.1), xunit (2.9.3), xunit.runner.visualstudio (3.1.4), net10.0, Microsoft.NET.Sdk

### Community 204 - "IAuthService"
Cohesion: 0.40
Nodes (3): ERP.Application, IServiceCollection, DependencyInjection

### Community 205 - "dashboard.ts"
Cohesion: 0.08
Nodes (22): Dashboard(), DashboardCharts, DIST_COLORS, pct(), MasterFormRoute(), MasterRoute(), MaterialReceipt, MenuManagement (+14 more)

### Community 206 - "frontend/package.json"
Cohesion: 0.40
Nodes (4): name, private, type, version

### Community 207 - "CompaniesController"
Cohesion: 0.40
Nodes (4): Line, Draft, PanelBody, PanelRow

### Community 214 - "AdminController"
Cohesion: 0.33
Nodes (7): HttpGet, HttpPost, IActionResult, List, Task, AdminController, SavePermissionsRequest

### Community 217 - "src/ERP.API/Program.cs"
Cohesion: 0.17
Nodes (8): ERP.Infrastructure.Services, ERP.Infrastructure, IHttpContextAccessor, IConfiguration, IServiceCollection, DependencyInjection, Guid, CurrentUserService

### Community 227 - "logic.ts"
Cohesion: 0.42
Nodes (7): evaluate(), isNum(), looseEq(), num(), strictEq(), truthy(), Vars

### Community 232 - "menuIcons.ts"
Cohesion: 0.33
Nodes (6): ICON_LIBRARY, ICON_NAMES, ICON_RULES, iconForMenu(), MENU_ICONS, resolveIcon()

### Community 236 - "t"
Cohesion: 0.60
Nodes (4): ItemPicker(), Props, ItemHit, searchItems()

## Knowledge Gaps
- **950 isolated node(s):** `node`, `ORACLE_USER`, `ORACLE_PASSWORD`, `ORACLE_CONNECT`, `ORACLE_MCP_ALLOW_WRITES` (+945 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **41 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ERPDbContext` connect `ERPDbContext` to `ERPDbContext`, `OmItemSubType`, `SalesOrderController`, `.RoleRefRx`, `ControllerBase`, `.Ok`, `MenusController`, `.SaveChangesAsync`, `IApplicationDbContext`, `FmMainSub`, `MasterController`, `FmSubAccount`, `OmCustComp`, `OmItemType`, `OmItemUom`, `MasterMcpService`, `UiDesignerController`, `.NotFound`, `OmPriceList`, `ERP.SharedKernel`, `WebAuthnController`, `ERP.Application.Common.Interfaces`, `UiController`, `SalesMastersController`, `ISqlQuery`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Why does `ERP.Application.Common.Interfaces` connect `ERP.Application.Common.Interfaces` to `.NotFound`, `UsersController`, `OmTxnDivision`, `ERP.SharedKernel`, `SalesOrderController`, `WebAuthnController`, `MenusController`, `.RegisterAsync`, `AssistantController`, `AiAssistant`, `JwtTokenGenerator`, `.SaveChangesAsync`, `IApplicationDbContext`, `UiFieldError`, `ControllerBase`, `src/ERP.API/Program.cs`, `ISqlQuery`, `.Handle`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Why does `UiDataEngine` connect `.RoleRefRx` to `.Run`, `children.ts`, `GetBranchesQueryHandler`, `UiDesignerController`, `UiDataEngine`, `menuRoutes.ts`, `UiDefinition.cs`, `ERP.Application.Common.Interfaces`, `ERPDbContext`, `ScreenRoutes.tsx`, `FmMainAccount`, `ISqlQuery`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **What connects `node`, `ORACLE_USER`, `ORACLE_PASSWORD` to the rest of the system?**
  _950 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ERPDbContext` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
- **Should `TIDS_ERP_WEB/frontend/src/components/Login.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._
- **Should `lookup.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08194905869324474 - nodes in this community are weakly interconnected._