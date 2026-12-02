# Graph Report - lucid-noyce-05f626  (2026-12-02)

## Corpus Check
- 387 files · ~520,143 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 4002 nodes · 8858 edges · 257 communities (196 shown, 61 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 501 edges (avg confidence: 0.79)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c5817693`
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
- UiFieldError
- ERP.Domain.Entities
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
- Result
- AssistantController
- Node.js
- UiScreenDef
- ERP.API.Metadata
- Metadata-Driven UI — Plan
- generate.mjs
- MCP Integration — How It Works
- designer.ts
- compilerOptions
- UiController
- chat.ts
- InvoiceController.cs
- registry.ts
- SalesMastersController
- PullWindow.tsx
- UiResolver.cs
- UiPublisher
- ISqlQuery
- .Handle
- http
- Part 2 — Config-driven Master Screens (built this session)
- oracle-mcp/package.json
- UiResolver
- .Run
- IRequestHandler
- TIDS ERP — MCP Integration
- Screen Designer — create a screen and put it on a menu
- ChildRowsDbTests
- .SaveChangesAsync
- UiTableDictionary
- MaterialReceipt.tsx
- admin.ts
- MenuController
- actions.tsx
- .SaveChildRowsAsync
- src/ERP.Infrastructure/DependencyInjection.cs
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
- .TemplateCreate
- ERP.API.csproj
- 3. Phases
- MetadataPoller
- strip_identity_column.py
- tids-oracle
- .Part
- Entity
- ERP.Infrastructure.csproj
- .CheckLookupsAsync
- GetCompanyByIdQueryHandler
- ERP.Identity.csproj
- SalesOrderController
- ValueObject
- .SaveAsync
- UiDataEngine
- .AddUiMetadata
- DapperSqlQuery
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
- .Handle
- ControllerBase
- devDependencies
- OmArea
- .Summary
- McpApiKeyMiddleware
- ErpMcpTools
- .MapResult
- OracleClobParameter
- Branch
- MasterApi
- children.ts
- UiRegistry
- OmCustGroup
- assistant.ts
- ERP.Contracts
- UiDataGenerations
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
- AdmGroupMenu
- ERP.Application.Common.Interfaces
- FmMainSub
- FmSubAccount
- OmCustCreditDiv
- OmItemGroup
- OmItemSubGroup
- OmSalesmanCompDivn
- AdmGroupMenuComp
- AdmMenu
- OmUom
- OtCustSaleRetHead
- OtGrHead
- OtGrItem
- OtInvoiceItem
- AdmUserCompDivision
- AdmUserCredential
- AdmUserFavMenu
- FmExchangeRate
- OmCustCompPriceList
- OmItemSubType
- OmItemType
- OmItemUom
- OmSalesmanComp
- OmSupplier
- OmSuppTerm
- OsStkLedger
- OtCustSaleRetTax
- OtGrTax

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

## Communities (257 total, 61 thin omitted)

### Community 0 - "ERPDbContext"
Cohesion: 0.29
Nodes (4): AggregateRoot, AuditableEntity, IMultiTenant, Entity

### Community 1 - "TIDS_ERP_WEB/frontend/src/components/Login.tsx"
Cohesion: 0.10
Nodes (13): [error, setError], handleSubmit(), [loading, setLoading], [password, setPassword], passwordError, [remember, setRemember], [showPass, setShowPass], [success, setSuccess] (+5 more)

### Community 2 - "lookup.tsx"
Cohesion: 0.09
Nodes (32): DepRow, DISPLAYS, FillAdder(), FillRow, Filter, FilterEntry, LookupLinks(), NewLookup (+24 more)

### Community 3 - "AuthService"
Cohesion: 0.20
Nodes (5): AdmLoginRequest, AuthController, GeneratePasswordRequest, AuthService, IAuthService

### Community 4 - "SalesInvoice.tsx"
Cohesion: 0.07
Nodes (72): asStr(), creditLimitOf(), CSV_COLS, csvCell(), DATE_PRESETS, DateFilterModal(), DatePreset, dateRangeFor() (+64 more)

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
Nodes (27): Modal(), Line, TotalsCardDialog(), camel(), guessLabel(), NUMERIC, yes(), Add (+19 more)

### Community 13 - "TIDS_ERP_WEB/frontend/src/components/Dashboard.tsx"
Cohesion: 0.50
Nodes (3): data, Icon, stats

### Community 70 - "Node.js Changelog"
Cohesion: 0.01
Nodes (315): 2009.06.11, Version 0.0.3, 2009.06.13, Version 0.0.4, 2009.06.18, Version 0.0.5, 2009.06.24, Version 0.0.6, 2009.06.30, Version 0.1.0, 2009.07.27, Version 0.1.1, 2009.08.01, Version 0.1.2, 2009.08.06, Version 0.1.3 (+307 more)

### Community 71 - ".Ok"
Cohesion: 0.08
Nodes (33): ItemSnap, CancellationToken, DateTime, Exception, HttpDelete, HttpGet, HttpPost, HttpPut (+25 more)

### Community 72 - "UiDesignerController"
Cohesion: 0.12
Nodes (20): Deps, FkInfo, Id, LookupTestRequest, Param, CancellationToken, Column, Dictionary (+12 more)

### Community 73 - "MenusController"
Cohesion: 0.14
Nodes (17): Authorize, HttpGet, HttpPost, HttpPut, IActionResult, List, string, Task (+9 more)

### Community 74 - "pull.tsx"
Cohesion: 0.13
Nodes (28): Fold(), Segment(), TextIn(), Toggle(), field(), bySeq(), extrasOf(), guessParams() (+20 more)

### Community 75 - "4. The waves: module by module"
Cohesion: 0.09
Nodes (21): 1. Where we are, 2. How each module is done, 3. Foundations: engine work that unblocks whole modules, 4. The waves: module by module, 5. Decisions needed, 6. Risks, 7. Tracking, Appendix A — Legacy forms with no metadata screen yet (+13 more)

### Community 76 - "MenuTabs.tsx"
Cohesion: 0.17
Nodes (25): Pane, restore(), ROOT_ROUTE, TabPanes(), TabsState, TabView, useMenuTabs(), TabContext (+17 more)

### Community 77 - "AiAssistant"
Cohesion: 0.26
Nodes (12): CancellationToken, IConfiguration, IHttpClientFactory, ILogger, IReadOnlyList, List, Task, AiAssistant (+4 more)

### Community 78 - "SalesReturn.tsx"
Cohesion: 0.08
Nodes (47): asStr(), csvCell(), DATE_PRESETS, DateFilterModal(), DatePreset, dateRangeFor(), emptyHeader(), formatPrettyDate() (+39 more)

### Community 79 - "UiFieldError"
Cohesion: 0.16
Nodes (13): Action, Func, GeneratedRegex, HashSet, IDictionary, IEnumerable, IReadOnlyDictionary, IReadOnlySet (+5 more)

### Community 80 - "ERP.Domain.Entities"
Cohesion: 0.05
Nodes (35): ERP.Domain.Entities, DbSet, IApplicationDbContext, AdmClient, AdmClientMenu, AdmCompanyMenu, AdmGroup, DateTime (+27 more)

### Community 81 - "master.ts"
Cohesion: 0.09
Nodes (51): asNum(), asStr(), CustomerCompanies(), KEY_FIELDS, MOVED, Nav, NAV_META, NAVS (+43 more)

### Community 82 - "getToken"
Cohesion: 0.19
Nodes (14): GuestOnly(), RequireAuth(), AskErp(), api(), askErp(), AskResult, fetchSuggestions(), decodeJwt() (+6 more)

### Community 83 - "MasterController"
Cohesion: 0.11
Nodes (24): char, hasMore, Label, rows, SaveError, Dictionary, Field, HttpDelete (+16 more)

### Community 84 - "dependencies"
Cohesion: 0.13
Nodes (15): dependencies, lucide-react, react, react-dom, react-router-dom, recharts, tailwindcss, @tailwindcss/vite (+7 more)

### Community 85 - "ERPDbContext"
Cohesion: 0.03
Nodes (50): IdentityRole, ModelBuilder, DateTime, FmDepartment, DateTime, FmMainAccount, DateTime, FmSubCurr (+42 more)

### Community 86 - "AiChat"
Cohesion: 0.11
Nodes (18): Call, message, CancellationToken, Dictionary, IConfiguration, IHttpClientFactory, ILogger, int (+10 more)

### Community 87 - "MasterPage.tsx"
Cohesion: 0.19
Nodes (16): asStr(), Cell(), emptyForm(), FieldInput(), groupFields(), Lines, MasterForm(), MasterPage() (+8 more)

### Community 88 - "menus.ts"
Cohesion: 0.14
Nodes (34): blank(), MenuEntryForm(), Props, toOptions(), emptyPerm(), MenuManagement(), PERM_FIELDS, PermKey (+26 more)

### Community 89 - "UiDesignerController"
Cohesion: 0.07
Nodes (33): Alias, BExtra, BSection, BSlot, GenColumn, GridSlot, JsonNode, SqlBatch (+25 more)

### Community 90 - "frontend/src/components/Login.tsx"
Cohesion: 0.15
Nodes (21): App(), ProfileDialog(), Props, clearRememberedUser(), getRememberedUser(), getUserId(), setRememberedUser(), api() (+13 more)

### Community 91 - "SalesOrder.tsx"
Cohesion: 0.12
Nodes (35): asStr(), creditLimitOf(), CSV_COLS, csvCell(), htmlEsc(), InlineSoTax(), money(), num() (+27 more)

### Community 92 - "behaviours.tsx"
Cohesion: 0.18
Nodes (16): Add, B, BehavioursTab(), byColumn(), colOpts(), Ctx, Edit, fieldOpts() (+8 more)

### Community 93 - "MasterMcpService"
Cohesion: 0.14
Nodes (12): Dictionary, IReadOnlyList, JsonElement, List, ok, PropertyInfo, result, Task (+4 more)

### Community 94 - "UiDesignerController"
Cohesion: 0.12
Nodes (21): GenerateRequest, RowRequest, CancellationToken, Dictionary, DynamicParameters, GenFk, HttpDelete, HttpGet (+13 more)

### Community 95 - "frontend/src/components/MainLayout.tsx"
Cohesion: 0.14
Nodes (24): cacheKeyFor(), hrefFor(), MainLayout(), MenuNode, readMenuCache(), writeMenuCache(), Hit, MenuSearch() (+16 more)

### Community 96 - ".NotFound"
Cohesion: 0.05
Nodes (53): CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult, lines (+45 more)

### Community 97 - "UiDesignerController"
Cohesion: 0.16
Nodes (17): LayoutOrError, Review, ReviewApplyRequest, SaveTemplateRequest, List, Body, CancellationToken, HttpDelete (+9 more)

### Community 98 - "ScreenDesigner.tsx"
Cohesion: 0.08
Nodes (28): Add, addRow(), camel(), Change, dropRow(), Edit, FieldsTab(), GROUPS (+20 more)

### Community 99 - "UiLookupRulesTests"
Cohesion: 0.07
Nodes (23): Binds, ProbeSpec, Dep, Func, GeneratedRegex, IEnumerable, IReadOnlyDictionary, IReadOnlyList (+15 more)

### Community 100 - "MetadataStore"
Cohesion: 0.09
Nodes (23): DocRow, IServiceScopeFactory, JavaScriptEncoder, JsonSerializerOptions, SemaphoreSlim, Snapshot, CancellationToken, DateTime (+15 more)

### Community 101 - "UserManagement.tsx"
Cohesion: 0.17
Nodes (23): DivOpt, EditTarget, emptyForm(), LocOpt, UserFormModal(), UserManagement(), api(), CompanyOpt (+15 more)

### Community 102 - "ERP.SharedKernel"
Cohesion: 0.12
Nodes (11): ERP.SharedKernel, Guid, Branch, Guid, IReadOnlyCollection, List, Company, DateTime (+3 more)

### Community 103 - "WebAuthnController"
Cohesion: 0.18
Nodes (15): AuthenticatorAssertionRawResponse, AuthenticatorAttestationRawResponse, IFido2, AllowAnonymous, Authorize, HttpDelete, HttpGet, HttpPost (+7 more)

### Community 104 - "companies.ts"
Cohesion: 0.16
Nodes (21): CompanySwitcher(), initials(), Props, asStr(), buildRevenue(), CompanyRevenue(), api(), Company (+13 more)

### Community 105 - "compilerOptions"
Cohesion: 0.08
Nodes (24): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection, moduleResolution (+16 more)

### Community 106 - "Result"
Cohesion: 0.17
Nodes (11): RoleManager, Task, IIdentityService, DateTime, Guid, IJwtTokenGenerator, AuthResponse, ERPDbContext (+3 more)

### Community 107 - "AssistantController"
Cohesion: 0.14
Nodes (17): ERP.API.Ai, CreatePlan, IAiChat, MissingField, CancellationToken, Dictionary, HttpGet, HttpPost (+9 more)

### Community 108 - "Node.js"
Cohesion: 0.08
Nodes (23): API documentation, Building Node.js, Collaborator emeriti, Collaborators, Contributing to Node.js, Current and LTS releases, Current project team members, Download (+15 more)

### Community 109 - "UiScreenDef"
Cohesion: 0.17
Nodes (15): SourceRow, HashSet, SrcBuild, IReadOnlyDictionary, JsonElement, LocalText, UiActionDef, UiAuditCols (+7 more)

### Community 110 - "ERP.API.Metadata"
Cohesion: 0.09
Nodes (12): ERP.API.Controllers, ERP.API.Metadata, ERP.Identity, ERP.Persistence.Services, ERP.API.Tests, ERP.Persistence, ERP.Application.Common.Interfaces, ERP.API.Masters (+4 more)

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
Nodes (62): ProcEditor(), TableInput(), LookupWizard(), parseFilter(), KIND, ReviewDialog(), SaveTemplateDialog(), TemplatesManager() (+54 more)

### Community 115 - "compilerOptions"
Cohesion: 0.10
Nodes (20): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, moduleResolution, noEmit (+12 more)

### Community 116 - "UiController"
Cohesion: 0.21
Nodes (14): ClaimsPrincipal, PublishRequest, Authorize, CancellationToken, DateTime, HttpGet, HttpPost, IActionResult (+6 more)

### Community 117 - "chat.ts"
Cohesion: 0.17
Nodes (12): ChatErp(), api(), ChatReply, ChatTurn, confirmCreate(), ConfirmResult, CreatePlan, sendChat() (+4 more)

### Community 118 - "InvoiceController.cs"
Cohesion: 0.22
Nodes (10): UiDocument, Dictionary, IReadOnlyDictionary, IReadOnlyList, JsonElement, Task, UiFieldError, UiHookContext (+2 more)

### Community 119 - "registry.ts"
Cohesion: 0.12
Nodes (20): MetaFormRoute(), MetaListRoute(), useScreen(), Preview(), FieldType, FormAction, MasterColumnConfig, MasterConfig (+12 more)

### Community 120 - "SalesMastersController"
Cohesion: 0.21
Nodes (15): AddCustCompDivnDto, CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult (+7 more)

### Community 121 - "PullWindow.tsx"
Cohesion: 0.20
Nodes (21): fmt(), message(), num(), NUMERIC, PullWindow(), Row, addableRefs(), clampQty() (+13 more)

### Community 122 - "UiResolver.cs"
Cohesion: 0.11
Nodes (19): UiMenuLink, IMemoryCache, IReadOnlyDictionary, JsonElement, CacheKey, ClientAction, ClientField, ClientFlag (+11 more)

### Community 123 - "UiPublisher"
Cohesion: 0.22
Nodes (10): CancellationToken, DateTime, ILogger, IReadOnlyList, string, Task, ActiveRow, UiPublishedVersion (+2 more)

### Community 124 - "ISqlQuery"
Cohesion: 0.07
Nodes (32): CommandDefinition, IDbConnection, IDbTransaction, CancellationToken, HttpGet, IActionResult, IWebHostEnvironment, string (+24 more)

### Community 125 - ".Handle"
Cohesion: 0.36
Nodes (7): ERP.Application.Companies.Commands.CreateCompany, CancellationToken, Guid, Task, CreateCompanyCommand, CreateCompanyCommandHandler, CreateCompanyCommandValidator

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
Cohesion: 0.20
Nodes (11): DateTime, HttpGet, HttpPost, HttpPut, IActionResult, List, Task, DivisionDto (+3 more)

### Community 130 - ".Run"
Cohesion: 0.26
Nodes (11): CancellationToken, Dictionary, Func, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult (+3 more)

### Community 131 - "IRequestHandler"
Cohesion: 0.19
Nodes (5): AbstractValidator, CreateBranchCommandHandler, CreateBranchCommandValidator, CreateCompanyCommandHandler, CreateCompanyCommandValidator

### Community 132 - "TIDS ERP — MCP Integration"
Cohesion: 0.14
Nodes (13): 1. What it is, 2. Endpoint & URL, 3. Authentication, 4. Tools exposed, 5. Safety model, 6. Connecting a client, 7. Operations checklist, 8. Extending the tool surface (+5 more)

### Community 133 - "Screen Designer — create a screen and put it on a menu"
Cohesion: 0.06
Nodes (31): 10. Quick checklist, 1. Before you start, 2. Create the screen from a template, 2b. Design it visually (tab **Builder**), 2c. Buttons on a record (tab **Buttons**), 2d. What the screen does on save (tab **Behaviours**), 2e. Your own templates, 2f. Add a totals card (button **Totals card**) (+23 more)

### Community 134 - "ChildRowsDbTests"
Cohesion: 0.09
Nodes (22): IDisposable, OpenLine, DbFact, Dictionary, IServiceScope, ITestOutputHelper, JsonElement, List (+14 more)

### Community 135 - ".SaveChangesAsync"
Cohesion: 0.15
Nodes (19): Fields, IDictionary, IReadOnlySet, ExpenseRow, GrLine, InvoiceHook, IScreenHook, ItemCodeHook (+11 more)

### Community 136 - "UiTableDictionary"
Cohesion: 0.12
Nodes (14): CancellationToken, ConcurrentDictionary, Dictionary, IReadOnlyCollection, string, Task, TimeSpan, ColumnRow (+6 more)

### Community 137 - "MaterialReceipt.tsx"
Cohesion: 0.16
Nodes (24): ItemUomPicker(), Props, asStr(), MaterialReceipt(), money(), MrvForm(), num(), Opt (+16 more)

### Community 138 - "admin.ts"
Cohesion: 0.44
Nodes (10): AdminDashboard(), AdminUser, api(), Company, fetchAllMenus(), fetchCompanies(), fetchPermissions(), fetchUsersByCompany() (+2 more)

### Community 139 - "MenuController"
Cohesion: 0.22
Nodes (7): MenuDto, HttpGet, IActionResult, IEnumerable, Task, MenuController, MenuDto

### Community 140 - "actions.tsx"
Cohesion: 0.10
Nodes (47): ActionCard(), ActionsTab(), Add, Edit, KINDS, PERMS, Remove, SOURCES (+39 more)

### Community 141 - ".SaveChildRowsAsync"
Cohesion: 0.20
Nodes (7): Column, Dictionary, Func, HashSet, IReadOnlyList, SrcPlan, Value

### Community 142 - "src/ERP.Infrastructure/DependencyInjection.cs"
Cohesion: 0.12
Nodes (10): ERP.Infrastructure.Security, ERP.Infrastructure.Services, IConfiguration, IServiceCollection, DependencyInjection, DateTime, Guid, string (+2 more)

### Community 143 - "ERP.Application.csproj"
Cohesion: 0.18
Nodes (9): AutoMapper (16.1.1), FluentValidation (12.1.1), FluentValidation.DependencyInjectionExtensions (12.1.1), Microsoft.EntityFrameworkCore (10.0.9), net10.0, MediatR (14.1.0), Microsoft.NET.Sdk, net10.0 (+1 more)

### Community 144 - ".MasterFromTable"
Cohesion: 0.18
Nodes (12): Linked, MasterFromTableRequest, Skipped, CancellationToken, GeneratedRegex, HttpPost, IActionResult, List (+4 more)

### Community 145 - "masters.tsx"
Cohesion: 0.24
Nodes (13): CONFIDENCE, done(), MastersFromTables(), problemOf(), Row, masterFromTable(), MasterFromTableResult, Confidence (+5 more)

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
Cohesion: 0.17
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

### Community 155 - ".TemplateCreate"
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
Nodes (6): InlineData, string, UiRowKeys, Fact, UiRowKeysTests, Theory

### Community 162 - "Entity"
Cohesion: 0.24
Nodes (6): IReadOnlyCollection, List, AggregateRoot, DateTime, DomainEvent, IDomainEvent

### Community 163 - "ERP.Infrastructure.csproj"
Cohesion: 0.29
Nodes (6): BCrypt.Net-Next (4.2.0), Microsoft.AspNetCore.Authentication.JwtBearer (10.0.9), Serilog.AspNetCore (10.0.0), net10.0, System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk

### Community 164 - ".CheckLookupsAsync"
Cohesion: 0.10
Nodes (18): PendingProbe, ProbeCond, ScreenPlan, Exception, CancellationToken, Dictionary, Func, HashSet (+10 more)

### Community 165 - "GetCompanyByIdQueryHandler"
Cohesion: 0.12
Nodes (14): ERP.Application.Companies.Queries.GetCompanyById, ERP.Contracts, Guid, HttpGet, HttpPost, IActionResult, Task, CompanyController (+6 more)

### Community 166 - "ERP.Identity.csproj"
Cohesion: 0.17
Nodes (10): Dapper (2.1.79), Microsoft.IdentityModel.Tokens (8.19.1), Oracle.EntityFrameworkCore (10.23.26200), net10.0, Microsoft.AspNetCore.Identity.EntityFrameworkCore (10.0.9), System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk, net10.0 (+2 more)

### Community 167 - "SalesOrderController"
Cohesion: 0.23
Nodes (11): Parent, Role, UiLookupDef, Action, Dictionary, Func, HashSet, IEnumerable (+3 more)

### Community 169 - ".SaveAsync"
Cohesion: 0.19
Nodes (12): P, Action, CancellationToken, DynamicParameters, IDictionary, List, Task, UiDataResult (+4 more)

### Community 170 - "UiDataEngine"
Cohesion: 0.12
Nodes (14): ConditionalWeakTable, ParentField, GeneratedRegex, IMemoryCache, int, IReadOnlyDictionary, long, Regex (+6 more)

### Community 171 - ".AddUiMetadata"
Cohesion: 0.40
Nodes (3): IConfiguration, IServiceCollection, MetadataServiceCollectionExtensions

### Community 172 - "DapperSqlQuery"
Cohesion: 0.19
Nodes (13): MasterPage, Cached, getScreen(), inflight, lookup(), mem, menuQuery(), readCache() (+5 more)

### Community 173 - "ERP.Modules.Purchase.Infrastructure.csproj"
Cohesion: 0.40
Nodes (4): net10.0, Microsoft.Extensions.Configuration.Abstractions (10.0.9), Microsoft.Extensions.DependencyInjection.Abstractions (10.0.9), Microsoft.NET.Sdk

### Community 174 - "AuthService"
Cohesion: 0.27
Nodes (6): DateTime, AdmUser, CancellationToken, IConfiguration, Task, AuthService

### Community 175 - "MetaGrid.tsx"
Cohesion: 0.20
Nodes (17): asStr(), csvCell(), depField(), fmt(), MetaGrid(), minWidth(), num(), NUMERIC (+9 more)

### Community 180 - "UiPullDefTests"
Cohesion: 0.16
Nodes (10): Result, UiPullDef, Dictionary, Fact, Func, HashSet, List, string (+2 more)

### Community 181 - "UiCompiler"
Cohesion: 0.07
Nodes (37): Errors, Issues, LookupRow, CancellationToken, Dictionary, Field, Func, GeneratedRegex (+29 more)

### Community 182 - "ScreenRoutes.tsx"
Cohesion: 0.15
Nodes (11): MasterFormRoute(), MasterRoute(), MaterialReceipt, MenuManagement, RequireSuperAdmin(), SalesInvoice, SalesOrder, SalesReturn (+3 more)

### Community 183 - ".Handle"
Cohesion: 0.24
Nodes (8): GetBranchesQueryHandler, IRequestHandler, CancellationToken, Guid, Task, CreateBranchCommand, CreateBranchCommandHandler, CreateBranchCommandValidator

### Community 184 - "ControllerBase"
Cohesion: 0.08
Nodes (21): ControllerBase, IHttpContextAccessor, MenuController, CancellationToken, HttpGet, IActionResult, Task, DashboardController (+13 more)

### Community 185 - "devDependencies"
Cohesion: 0.13
Nodes (15): eslint, @eslint/js, eslint-plugin-react-refresh, devDependencies, eslint, @eslint/js, eslint-plugin-react-refresh, globals (+7 more)

### Community 187 - ".Summary"
Cohesion: 0.31
Nodes (12): applyChange(), applyFill(), asText(), depKey(), DepMap, descendants(), isComplete(), latestRequest() (+4 more)

### Community 188 - "McpApiKeyMiddleware"
Cohesion: 0.38
Nodes (4): HttpContext, IApplicationBuilder, string, McpApiKeyMiddleware

### Community 189 - "ErpMcpTools"
Cohesion: 0.29
Nodes (6): Description, McpServerTool, CancellationToken, JsonElement, Task, ErpMcpTools

### Community 190 - ".MapResult"
Cohesion: 0.14
Nodes (12): ActionResult, ERP.Application.Branches.Queries.GetBranches, ERP.Application.Branches.Commands.CreateBranch, ISender, ApiControllerBase, HttpGet, HttpPost, IActionResult (+4 more)

### Community 191 - "OracleClobParameter"
Cohesion: 0.33
Nodes (4): ICustomQueryParameter, IDbCommand, string, OracleClobParameter

### Community 192 - "Branch"
Cohesion: 0.18
Nodes (5): ApplicationUser, AuditableEntity, Branch, IdentityUser, IMultiTenant

### Community 194 - "children.ts"
Cohesion: 0.22
Nodes (10): PullWindowRefs, GridConfig, PullRefOption, Lines, Row, rowChanged(), same(), loaded (+2 more)

### Community 195 - "UiRegistry"
Cohesion: 0.40
Nodes (3): IReadOnlyDictionary, IReadOnlySet, UiRegistry

### Community 197 - "assistant.ts"
Cohesion: 0.29
Nodes (8): IRequest, CancellationToken, Task, GetCompanyByIdQuery, GetCompanyByIdQueryHandler, CompanyDto, Error, Result

### Community 198 - "ERP.Contracts"
Cohesion: 0.46
Nodes (6): CancellationToken, IReadOnlyList, Task, GetBranchesQuery, GetBranchesQueryHandler, BranchDto

### Community 199 - "UiDataGenerations"
Cohesion: 0.27
Nodes (7): Sections, IEnumerable, KeyValuePair, Dictionary, JsonArray, JsonObject, TplRow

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
Cohesion: 0.33
Nodes (7): HttpGet, HttpPost, IActionResult, List, Task, AdminController, SavePermissionsRequest

### Community 215 - ".Eval"
Cohesion: 0.29
Nodes (5): A, Func, IReadOnlySet, JsonElement, UiLogic

### Community 216 - "OmPriceList"
Cohesion: 0.29
Nodes (6): Error, IEnumerable, JsonElement, IReadOnlyList, UiFieldDef, Values

### Community 217 - ".AddSalesModule"
Cohesion: 0.10
Nodes (13): ERP.Modules.Sales.Infrastructure, ERP.API.Mcp, ERP.Modules.Purchase.Infrastructure, ERP.Application, ERP.Infrastructure, IServiceCollection, DependencyInjection, IConfiguration (+5 more)

### Community 218 - "OtSoItem"
Cohesion: 0.22
Nodes (3): GetCompanyByIdQueryHandler, IdentityService, IIdentityService

### Community 219 - ".AddPurchaseModule"
Cohesion: 0.25
Nodes (3): Entity, IEquatable, Entity

### Community 227 - "ERP.Application"
Cohesion: 0.42
Nodes (7): evaluate(), isNum(), looseEq(), num(), strictEq(), truthy(), Vars

### Community 228 - "AdmGroupMenu"
Cohesion: 0.29
Nodes (3): ERPDbContext, IApplicationDbContext, IdentityDbContext

### Community 229 - "ERP.Application.Common.Interfaces"
Cohesion: 0.50
Nodes (3): IConfiguration, IServiceCollection, DependencyInjection

### Community 232 - "OmCustCreditDiv"
Cohesion: 0.33
Nodes (6): ICON_LIBRARY, ICON_NAMES, ICON_RULES, iconForMenu(), MENU_ICONS, resolveIcon()

### Community 234 - "OmItemSubGroup"
Cohesion: 0.07
Nodes (14): DateTime, FmCurrency, DateTime, OmCustomer, DateTime, OmCustPaymentTerm, DateTime, OmExpense (+6 more)

### Community 236 - "AdmGroupMenuComp"
Cohesion: 0.60
Nodes (4): ItemPicker(), Props, ItemHit, searchItems()

### Community 237 - "AdmMenu"
Cohesion: 0.50
Nodes (3): DateTime, Guid, ApplicationUser

### Community 242 - "OtInvoiceItem"
Cohesion: 0.67
Nodes (3): Fields, LineValues, Tax

## Knowledge Gaps
- **947 isolated node(s):** `node`, `ORACLE_USER`, `ORACLE_PASSWORD`, `ORACLE_CONNECT`, `ORACLE_MCP_ALLOW_WRITES` (+942 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **61 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ERPDbContext` connect `ERPDbContext` to `OmItemSubType`, `OmItemType`, `OmItemUom`, `OmSalesmanComp`, `OmSupplier`, `OmSuppTerm`, `OsStkLedger`, `OtCustSaleRetTax`, `OtGrTax`, `UiDataEngine`, `AuthService`, `ControllerBase`, `OmArea`, `OmCustGroup`, `.Ok`, `OmCustGroupType`, `OmReason`, `CompaniesController`, `ERP.Domain.Entities`, `OtCustSaleRetItem`, `MasterController`, `SalesMastersController`, `MasterMcpService`, `UiDesignerController`, `.NotFound`, `AdmGroupMenu`, `ERP.SharedKernel`, `FmMainSub`, `FmSubAccount`, `OmItemGroup`, `OmItemSubGroup`, `AdmMenu`, `ERP.API.Metadata`, `OmUom`, `OtGrItem`, `AdmUserCompDivision`, `UiController`, `AdmUserCredential`, `AdmUserFavMenu`, `FmExchangeRate`, `UiPublisher`, `ISqlQuery`, `OmCustCompPriceList`?**
  _High betweenness centrality (0.061) - this node is a cross-community bridge._
- **Why does `ERP.Application.Common.Interfaces` connect `ERP.API.Metadata` to `UiResolver`, `.SaveChangesAsync`, `UiTableDictionary`, `src/ERP.Infrastructure/DependencyInjection.cs`, `GetCompanyByIdQueryHandler`, `UiDataEngine`, `UiCompiler`, `.Handle`, `ControllerBase`, `assistant.ts`, `ERP.Contracts`, `.Ok`, `MenusController`, `IAuthService`, `AiAssistant`, `ERP.Domain.Entities`, `.NotFound`, `MetadataStore`, `Result`, `AssistantController`, `UiPublisher`, `ISqlQuery`, `.Handle`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Why does `UiDataEngine` connect `UiDataEngine` to `.Run`, `.CheckLookupsAsync`, `UiDesignerController`, `.SaveAsync`, `.SaveChildRowsAsync`, `ERPDbContext`, `OmPriceList`, `ISqlQuery`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **What connects `node`, `ORACLE_USER`, `ORACLE_PASSWORD` to the rest of the system?**
  _947 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `TIDS_ERP_WEB/frontend/src/components/Login.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._
- **Should `lookup.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09176788124156546 - nodes in this community are weakly interconnected._
- **Should `SalesInvoice.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.0656140350877193 - nodes in this community are weakly interconnected._