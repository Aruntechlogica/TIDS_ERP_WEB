# Graph Report - designer-lookups  (2026-10-30)

## Corpus Check
- 348 files · ~474,722 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3656 nodes · 7980 edges · 251 communities (177 shown, 74 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 473 edges (avg confidence: 0.79)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `dba11983`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ERPDbContext
- TIDS_ERP_WEB/frontend/src/components/Login.tsx
- lookup.tsx
- AuthService
- ErpMcpTools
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
- .NotFound
- UiCompiler
- UiLookupRulesTests
- AiAssistant
- SalesReturn.tsx
- UiFieldError
- ERP.Domain.Entities
- master.ts
- adapter.ts
- MasterController
- dependencies
- ERPDbContext
- AiChat
- MasterPage.tsx
- menus.ts
- UiDataEngine
- getToken
- SalesOrder.tsx
- behaviours.tsx
- .SaveAsync
- UiDesignerController
- frontend/src/components/MainLayout.tsx
- MaterialReceiptController
- UiDesignerController
- ScreenDesigner.tsx
- LookupDbTests
- MetadataStore
- UserManagement.tsx
- ERP.SharedKernel
- UiLookupRules
- companies.ts
- compilerOptions
- Result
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
- .SaveChangesAsync
- SalesMastersController
- .BuildLinesAsync
- SalesInvoice.tsx
- UiResolver.cs
- UiPublisher
- DapperSqlQuery
- ERP.Contracts
- http
- Part 2 — Config-driven Master Screens (built this session)
- oracle-mcp/package.json
- UiRegistry
- .Run
- IRequestHandler
- TIDS ERP — MCP Integration
- Screen Designer — create a screen and put it on a menu
- frontend/src/App.tsx
- ControllerBase
- SrcPlan
- MasterMcpService
- admin.ts
- MenuController
- ruleLogic.ts
- .BuildPlanAsync
- src/ERP.Infrastructure/DependencyInjection.cs
- ERP.Application.csproj
- FavoritesController
- .CheckLookupsAsync
- .Handle
- .Build
- index.mjs
- ReviewChange
- .CompileLookup
- ERP.Modules.Purchase.Application.csproj
- ERP.Modules.Sales.Infrastructure.csproj
- extract-registry.mjs
- ERP.slnx
- ItemPicker.tsx
- ERP.API.csproj
- UiTableDictionary
- MetadataPoller
- strip_identity_column.py
- tids-oracle
- devDependencies
- Entity
- ERP.Infrastructure.csproj
- .AddSalesModule
- IAuthService
- ERP.Identity.csproj
- AuthService
- ValueObject
- actions.tsx
- .Eval
- .AddUiMetadata
- menuRoutes.ts
- ERP.Modules.Purchase.Infrastructure.csproj
- CompaniesController
- .Flatten
- Workflow: graphify
- React + TypeScript + Vite
- frontend/src/vite-env.d.ts
- tsconfig.json
- ICurrentUserService
- .CompileAsync
- AdminController
- OmArea
- GetCompanyByIdQueryHandler
- scripts
- Issues
- .MapResult
- src/ERP.API/Program.cs
- ERP.API.Tests.csproj
- .BaseWhere
- src/ERP.Persistence/Services/IdentityService.cs
- Branch
- FmCurrency
- assistant.ts
- .Handle
- UiDesignerController
- frontend/package.json
- AdmGroupMenuComp
- AdmUserFavMenu
- FmMainAccount
- CustomerCompanies.tsx
- OmCustGroup
- FmDepartment
- OmItem
- OmItemGroupDivision
- FmDivision
- FmExchangeRate
- FmSubAccount
- FmSubCurr
- OmSuppTerm
- OmTerm
- OmCustGroupType
- OtCustSaleRetItem
- OtGrExp
- OtInvoiceItem
- OtInvoiceTax
- OmCountry
- OmCustCompDivn
- OmCustomer
- npm
- npx
- rules/graphify.md
- CLAUDE.md
- corepack
- OmCustPaymentTerm
- OmExpense
- OmItemType
- OmItemUom
- MasterApi
- OmPriceList
- OmReason
- OmSalesman
- OmSalesmanComp
- OmSalesmanCompDivn
- OmSuppBank
- OmSuppItem
- OmSupplier
- OmTxnDivision
- FmMainSub
- OsStkLedger
- OtCustSaleRetTax
- OtGrTax
- OtSoItem
- @eslint/js
- @types/react
- typescript
- typescript-eslint
- @vitejs/plugin-react

## God Nodes (most connected - your core abstractions)
1. `Node.js Changelog` - 315 edges
2. `ERPDbContext` - 110 edges
3. `ERP.Domain.Entities` - 101 edges
4. `UiDataEngine` - 62 edges
5. `InvoiceController` - 51 edges
6. `UiCompiler` - 49 edges
7. `ERP.Application.Common.Interfaces` - 48 edges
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
- `SalesInvoice()` --indirect_call--> `q()`  [INFERRED]
  frontend/src/components/SalesInvoice.tsx → tools/ui-import/generate.mjs
- `ItemPullModal()` --indirect_call--> `q()`  [INFERRED]
  frontend/src/components/SalesInvoice.tsx → tools/ui-import/generate.mjs

## Import Cycles
- None detected.

## Communities (251 total, 74 thin omitted)

### Community 0 - "ERPDbContext"
Cohesion: 0.14
Nodes (7): AggregateRoot, AuditableEntity, IMultiTenant, Entity, ERPDbContext, IApplicationDbContext, IdentityDbContext

### Community 1 - "TIDS_ERP_WEB/frontend/src/components/Login.tsx"
Cohesion: 0.10
Nodes (13): [error, setError], handleSubmit(), [loading, setLoading], [password, setPassword], passwordError, [remember, setRemember], [showPass, setShowPass], [success, setSuccess] (+5 more)

### Community 2 - "lookup.tsx"
Cohesion: 0.09
Nodes (34): DepRow, DISPLAYS, FillRow, Filter, FilterEntry, LookupLinks(), LookupWizard(), NewLookup (+26 more)

### Community 3 - "AuthService"
Cohesion: 0.18
Nodes (5): AdmLoginRequest, AuthController, GeneratePasswordRequest, AuthService, IAuthService

### Community 4 - "ErpMcpTools"
Cohesion: 0.29
Nodes (6): Description, McpServerTool, CancellationToken, JsonElement, Task, ErpMcpTools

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
Nodes (30): Fold(), Group(), Segment(), TextIn(), Toggle(), Line, TotalsCardDialog(), camel() (+22 more)

### Community 13 - "TIDS_ERP_WEB/frontend/src/components/Dashboard.tsx"
Cohesion: 0.50
Nodes (3): data, Icon, stats

### Community 70 - "Node.js Changelog"
Cohesion: 0.01
Nodes (315): 2009.06.11, Version 0.0.3, 2009.06.13, Version 0.0.4, 2009.06.18, Version 0.0.5, 2009.06.24, Version 0.0.6, 2009.06.30, Version 0.1.0, 2009.07.27, Version 0.1.1, 2009.08.01, Version 0.1.2, 2009.08.06, Version 0.1.3 (+307 more)

### Community 71 - ".Ok"
Cohesion: 0.18
Nodes (13): CancellationToken, HttpDelete, HttpGet, HttpPut, IActionResult, string, Task, AddCustCompDivnDto (+5 more)

### Community 72 - "UiDesignerController"
Cohesion: 0.08
Nodes (31): Alias, BExtra, BSection, BSlot, GenColumn, GridSlot, JsonNode, Body (+23 more)

### Community 73 - "MenusController"
Cohesion: 0.06
Nodes (43): AuthenticatorAssertionRawResponse, AuthenticatorAttestationRawResponse, IFido2, Authorize, HttpGet, HttpPost, HttpPut, IActionResult (+35 more)

### Community 74 - ".NotFound"
Cohesion: 0.14
Nodes (21): CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult, lines (+13 more)

### Community 75 - "UiCompiler"
Cohesion: 0.11
Nodes (18): Field, GeneratedRegex, long, Regex, string, ActionRow, ColumnRow, FieldRow (+10 more)

### Community 76 - "UiLookupRulesTests"
Cohesion: 0.11
Nodes (11): Fact, Dep, Func, IEnumerable, IReadOnlyDictionary, IReadOnlyList, JsonElement, Dep (+3 more)

### Community 77 - "AiAssistant"
Cohesion: 0.26
Nodes (12): CancellationToken, IConfiguration, IHttpClientFactory, ILogger, IReadOnlyList, List, Task, AiAssistant (+4 more)

### Community 78 - "SalesReturn.tsx"
Cohesion: 0.08
Nodes (51): asStr(), csvCell(), DATE_PRESETS, DateFilterModal(), DatePreset, dateRangeFor(), emptyHeader(), formatPrettyDate() (+43 more)

### Community 79 - "UiFieldError"
Cohesion: 0.07
Nodes (46): Fields, Action, Func, GeneratedRegex, HashSet, IDictionary, IEnumerable, IReadOnlyDictionary (+38 more)

### Community 80 - "ERP.Domain.Entities"
Cohesion: 0.06
Nodes (28): ERP.Domain.Entities, DbSet, IApplicationDbContext, AdmClient, AdmClientMenu, AdmCompanyMenu, AdmGroup, DateTime (+20 more)

### Community 81 - "master.ts"
Cohesion: 0.09
Nodes (41): asStr(), blankRow(), DivisionDepartments(), KEY_FIELDS, asNum(), asStr(), ItemChildren(), NAV_META (+33 more)

### Community 82 - "adapter.ts"
Cohesion: 0.10
Nodes (33): MetaFormRoute(), MetaListRoute(), useScreen(), Preview(), FieldType, FormAction, GridConfig, LookupLoadOpts (+25 more)

### Community 83 - "MasterController"
Cohesion: 0.12
Nodes (20): char, hasMore, Label, rows, SaveError, Dictionary, Field, HttpDelete (+12 more)

### Community 84 - "dependencies"
Cohesion: 0.13
Nodes (15): dependencies, lucide-react, react, react-dom, react-router-dom, recharts, tailwindcss, @tailwindcss/vite (+7 more)

### Community 85 - "ERPDbContext"
Cohesion: 0.05
Nodes (25): IdentityRole, ModelBuilder, DateTime, OmCity, DateTime, OmCustComp, DateTime, OmCustCreditDiv (+17 more)

### Community 86 - "AiChat"
Cohesion: 0.10
Nodes (21): Call, message, CancellationToken, Dictionary, IConfiguration, IHttpClientFactory, ILogger, int (+13 more)

### Community 87 - "MasterPage.tsx"
Cohesion: 0.10
Nodes (46): asStr(), Cell(), emptyForm(), FieldInput(), groupFields(), Lines, MasterForm(), MasterPage() (+38 more)

### Community 88 - "menus.ts"
Cohesion: 0.08
Nodes (54): asStr(), MaterialReceipt(), money(), MrvForm(), num(), Opt, today(), blank() (+46 more)

### Community 89 - "UiDataEngine"
Cohesion: 0.10
Nodes (17): ConditionalWeakTable, ParentField, ScreenPlan, Column, Exception, IMemoryCache, int, IReadOnlyDictionary (+9 more)

### Community 90 - "getToken"
Cohesion: 0.13
Nodes (27): GuestOnly(), RequireAuth(), App(), ProfileDialog(), Props, clearRememberedUser(), decodeJwt(), getRememberedUser() (+19 more)

### Community 91 - "SalesOrder.tsx"
Cohesion: 0.14
Nodes (32): asStr(), creditLimitOf(), CSV_COLS, csvCell(), htmlEsc(), InlineSoTax(), money(), num() (+24 more)

### Community 92 - "behaviours.tsx"
Cohesion: 0.16
Nodes (17): Add, B, BehavioursTab(), byColumn(), colOpts(), Ctx, Edit, fieldOpts() (+9 more)

### Community 93 - ".SaveAsync"
Cohesion: 0.24
Nodes (6): CancellationToken, IReadOnlyList, JsonElement, Task, UiDataResult, UiRequestCtx

### Community 94 - "UiDesignerController"
Cohesion: 0.11
Nodes (24): GenerateRequest, RowRequest, CancellationToken, Dictionary, DynamicParameters, GeneratedRegex, GenFk, HttpDelete (+16 more)

### Community 95 - "frontend/src/components/MainLayout.tsx"
Cohesion: 0.12
Nodes (25): cacheKeyFor(), hrefFor(), MainLayout(), MenuNode, readMenuCache(), writeMenuCache(), basePath(), MenuTabs() (+17 more)

### Community 96 - "MaterialReceiptController"
Cohesion: 0.13
Nodes (20): CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult, lines (+12 more)

### Community 97 - "UiDesignerController"
Cohesion: 0.14
Nodes (19): LayoutOrError, Review, ReviewApplyRequest, SaveTemplateRequest, SqlBatch, BField, Body, CancellationToken (+11 more)

### Community 98 - "ScreenDesigner.tsx"
Cohesion: 0.08
Nodes (30): Add, addRow(), camel(), Change, dropRow(), Edit, FieldsTab(), GROUPS (+22 more)

### Community 99 - "LookupDbTests"
Cohesion: 0.16
Nodes (13): DbFact, IDisposable, IPublisher, IServiceScope, ITestOutputHelper, ServiceProvider, CancellationToken, Dictionary (+5 more)

### Community 100 - "MetadataStore"
Cohesion: 0.11
Nodes (20): DocRow, IServiceScopeFactory, SemaphoreSlim, Snapshot, CancellationToken, DateTime, ILogger, IReadOnlyCollection (+12 more)

### Community 101 - "UserManagement.tsx"
Cohesion: 0.17
Nodes (23): DivOpt, EditTarget, emptyForm(), LocOpt, UserFormModal(), UserManagement(), api(), CompanyOpt (+15 more)

### Community 102 - "ERP.SharedKernel"
Cohesion: 0.10
Nodes (14): ERP.SharedKernel, Guid, Branch, Guid, IReadOnlyCollection, List, Company, DateTime (+6 more)

### Community 103 - "UiLookupRules"
Cohesion: 0.11
Nodes (12): Binds, ProbeSpec, GeneratedRegex, IReadOnlySet, KeyValuePair, Regex, Sql, Dep (+4 more)

### Community 104 - "companies.ts"
Cohesion: 0.16
Nodes (22): CompanySwitcher(), initials(), Props, asStr(), buildRevenue(), CompanyRevenue(), api(), Company (+14 more)

### Community 105 - "compilerOptions"
Cohesion: 0.08
Nodes (24): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection, moduleResolution (+16 more)

### Community 106 - "Result"
Cohesion: 0.18
Nodes (13): RoleManager, Task, IIdentityService, DateTime, Guid, IJwtTokenGenerator, AuthResponse, ERPDbContext (+5 more)

### Community 107 - "AssistantController"
Cohesion: 0.18
Nodes (14): ERP.API.Ai, CancellationToken, Dictionary, HttpGet, HttpPost, IActionResult, JsonElement, List (+6 more)

### Community 108 - "Node.js"
Cohesion: 0.08
Nodes (23): API documentation, Building Node.js, Collaborator emeriti, Collaborators, Contributing to Node.js, Current and LTS releases, Current project team members, Download (+15 more)

### Community 109 - "UiScreenDef"
Cohesion: 0.28
Nodes (16): IReadOnlyDictionary, IReadOnlyList, JsonElement, LocalText, UiActionDef, UiAuditCols, UiFieldDef, UiFilterDef (+8 more)

### Community 110 - "ERP.Application.Common.Interfaces"
Cohesion: 0.12
Nodes (10): ERP.API.Controllers, ERP.API.Metadata, ERP.API.Tests, ERP.Persistence, ERP.Application.Common.Interfaces, ERP.API.Masters, FactAttribute, List (+2 more)

### Community 111 - "Metadata-Driven UI — Plan"
Cohesion: 0.08
Nodes (23): 10. Phases, 11. Data change vs. code change, after this work, 12. Risks, 13. Decisions needed before Phase 0, 14. Lookups and dependent lists (2026-10-30), 1. What the research found, 2. Design principles, 3. Architecture (+15 more)

### Community 112 - "generate.mjs"
Cohesion: 0.10
Nodes (17): ALIASES, backend, HOOKS, ids, js(), lookupFor(), lookups, masterKeys (+9 more)

### Community 113 - "MCP Integration — How It Works"
Cohesion: 0.09
Nodes (20): 1. ERP‑as‑MCP‑server (`ErpMcpTools`), 2. Oracle developer MCP (`tools/oracle-mcp`), 3. The shared tool surface (used by both #1 and the in‑app chat), Configuration (`.mcp.json`), Configuration reference, File map, `IAiAssistant` — whitelisted reports, `IAiChat` — free‑form chat with *proposed* creates (+12 more)

### Community 114 - "designer.ts"
Cohesion: 0.06
Nodes (53): TableInput(), Modal(), KIND, ReviewDialog(), SaveTemplateDialog(), TemplatesManager(), HistoryTab(), MenusTab() (+45 more)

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
Cohesion: 0.16
Nodes (16): CancellationToken, DateTime, HttpGet, HttpPost, HttpPut, IActionResult, List, Task (+8 more)

### Community 119 - "SalesMastersController"
Cohesion: 0.19
Nodes (15): AddCustCompDivnDto, CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult (+7 more)

### Community 120 - ".BuildLinesAsync"
Cohesion: 0.10
Nodes (20): ItemSnap, DateTime, Exception, HttpPost, lines, List, net, Queue (+12 more)

### Community 121 - "SalesInvoice.tsx"
Cohesion: 0.07
Nodes (67): ItemUomPicker(), Props, asStr(), creditLimitOf(), CSV_COLS, csvCell(), DATE_PRESETS, DateFilterModal() (+59 more)

### Community 122 - "UiResolver.cs"
Cohesion: 0.13
Nodes (17): UiMenuLink, IMemoryCache, JsonElement, CacheKey, ClientAction, ClientField, ClientFlag, ClientList (+9 more)

### Community 123 - "UiPublisher"
Cohesion: 0.22
Nodes (10): CancellationToken, DateTime, ILogger, IReadOnlyList, string, Task, ActiveRow, UiPublishedVersion (+2 more)

### Community 124 - "DapperSqlQuery"
Cohesion: 0.23
Nodes (12): CommandDefinition, IDbConnection, IDbTransaction, CancellationToken, DataTable, ERPDbContext, Func, IReadOnlyDictionary (+4 more)

### Community 125 - "ERP.Contracts"
Cohesion: 0.16
Nodes (13): ERP.Contracts, CancellationToken, IReadOnlyList, Task, GetBranchesQuery, GetBranchesQueryHandler, LoginRequest, RefreshTokenRequest (+5 more)

### Community 126 - "http"
Cohesion: 0.13
Nodes (15): ASPNETCORE_ENVIRONMENT, applicationUrl, commandName, dotnetRunMessages, environmentVariables, launchBrowser, applicationUrl, commandName (+7 more)

### Community 127 - "Part 2 — Config-driven Master Screens (built this session)"
Cohesion: 0.13
Nodes (14): 1.1 Data model, 1.2 Backend — resolving a user's menus, 1.3 Frontend — rendering the sidebar, 1.4 Menu → page resolution, 2.1 The problem, 2.2 The solution — one engine, config per master, 2.3 Backend, 2.4 Frontend (+6 more)

### Community 128 - "oracle-mcp/package.json"
Cohesion: 0.13
Nodes (14): @modelcontextprotocol/sdk, oracledb, bin, tids-oracle-mcp, dependencies, @modelcontextprotocol/sdk, oracledb, description (+6 more)

### Community 129 - "UiRegistry"
Cohesion: 0.40
Nodes (3): IReadOnlyDictionary, IReadOnlySet, UiRegistry

### Community 130 - ".Run"
Cohesion: 0.28
Nodes (11): CancellationToken, Dictionary, Func, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult (+3 more)

### Community 131 - "IRequestHandler"
Cohesion: 0.12
Nodes (8): CreateBranchCommandHandler, CreateCompanyCommandHandler, GetBranchesQueryHandler, GetCompanyByIdQueryHandler, IdentityService, IIdentityService, IRequestHandler, Result

### Community 132 - "TIDS ERP — MCP Integration"
Cohesion: 0.14
Nodes (13): 1. What it is, 2. Endpoint & URL, 3. Authentication, 4. Tools exposed, 5. Safety model, 6. Connecting a client, 7. Operations checklist, 8. Extending the tool surface (+5 more)

### Community 133 - "Screen Designer — create a screen and put it on a menu"
Cohesion: 0.07
Nodes (28): 10. Quick checklist, 1. Before you start, 2. Create the screen from a template, 2b. Design it visually (tab **Builder**), 2c. Buttons on a record (tab **Buttons**), 2d. What the screen does on save (tab **Behaviours**), 2e. Your own templates, 2f. Add a totals card (button **Totals card**) (+20 more)

### Community 134 - "frontend/src/App.tsx"
Cohesion: 0.08
Nodes (22): MasterFormRoute(), MasterRoute(), MaterialReceipt, MenuManagement, RequireSuperAdmin(), SalesInvoice, SalesOrder, SalesReturn (+14 more)

### Community 135 - "ControllerBase"
Cohesion: 0.09
Nodes (22): ControllerBase, MenuController, CancellationToken, HttpGet, IActionResult, IWebHostEnvironment, string, Task (+14 more)

### Community 136 - "SrcPlan"
Cohesion: 0.19
Nodes (9): Action, Dictionary, Error, Func, IDictionary, IEnumerable, SrcPlan, Value (+1 more)

### Community 137 - "MasterMcpService"
Cohesion: 0.13
Nodes (16): Dictionary, IReadOnlyList, JsonElement, List, ok, PropertyInfo, result, Task (+8 more)

### Community 138 - "admin.ts"
Cohesion: 0.44
Nodes (10): AdminDashboard(), AdminUser, api(), Company, fetchAllMenus(), fetchCompanies(), fetchPermissions(), fetchUsersByCompany() (+2 more)

### Community 139 - "MenuController"
Cohesion: 0.16
Nodes (9): MenuDto, HttpGet, IActionResult, IEnumerable, Task, MenuController, MenuDto, DateTime (+1 more)

### Community 140 - "ruleLogic.ts"
Cohesion: 0.13
Nodes (38): FormulaEditor(), TokenInput(), BinOp, describeFormula(), formulaInputs(), Grid, logicToTokens(), Model (+30 more)

### Community 141 - ".BuildPlanAsync"
Cohesion: 0.22
Nodes (10): BPlan, CancellationToken, HttpGet, HttpPost, IActionResult, IReadOnlyDictionary, Task, TplRow (+2 more)

### Community 142 - "src/ERP.Infrastructure/DependencyInjection.cs"
Cohesion: 0.14
Nodes (10): ERP.Infrastructure.Security, ERP.Infrastructure, IConfiguration, IServiceCollection, DependencyInjection, DateTime, Guid, string (+2 more)

### Community 143 - "ERP.Application.csproj"
Cohesion: 0.18
Nodes (9): AutoMapper (16.1.1), FluentValidation (12.1.1), FluentValidation.DependencyInjectionExtensions (12.1.1), Microsoft.EntityFrameworkCore (10.0.9), net10.0, MediatR (14.1.0), Microsoft.NET.Sdk, net10.0 (+1 more)

### Community 144 - "FavoritesController"
Cohesion: 0.27
Nodes (7): HttpDelete, HttpGet, HttpPost, IActionResult, Task, FavoritesController, PinRequest

### Community 145 - ".CheckLookupsAsync"
Cohesion: 0.14
Nodes (13): PendingProbe, ProbeCond, CancellationToken, Dictionary, Func, int, IReadOnlyDictionary, IReadOnlyList (+5 more)

### Community 146 - ".Handle"
Cohesion: 0.31
Nodes (7): IRequest, CancellationToken, Guid, Task, CreateCompanyCommand, CreateCompanyCommandHandler, CreateCompanyCommandValidator

### Community 147 - ".Build"
Cohesion: 0.33
Nodes (6): Params, DynamicParameters, int, Sql, SqlBatch, StringBuilder

### Community 148 - "index.mjs"
Cohesion: 0.20
Nodes (4): READ_TOOLS, server, transport, WRITE_TOOL

### Community 149 - "ReviewChange"
Cohesion: 0.25
Nodes (9): bool, object, Action, BField, int, List, string, Review (+1 more)

### Community 150 - ".CompileLookup"
Cohesion: 0.18
Nodes (10): Errors, LookupRow, CancellationToken, Dictionary, IReadOnlyDictionary, IReadOnlyList, Lookup, Task (+2 more)

### Community 151 - "ERP.Modules.Purchase.Application.csproj"
Cohesion: 0.22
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

### Community 155 - "ItemPicker.tsx"
Cohesion: 0.60
Nodes (4): ItemPicker(), Props, ItemHit, searchItems()

### Community 156 - "ERP.API.csproj"
Cohesion: 0.25
Nodes (7): FastReport.Core (2025.1.18), Fido2.AspNet (4.0.1), Microsoft.AspNetCore.OpenApi (10.0.9), ModelContextProtocol.AspNetCore (2.0.0), Scalar.AspNetCore (2.16.10), Microsoft.NET.Sdk.Web, net10.0

### Community 157 - "UiTableDictionary"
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

### Community 161 - "devDependencies"
Cohesion: 0.13
Nodes (15): eslint, eslint-plugin-react-hooks, eslint-plugin-react-refresh, devDependencies, eslint, eslint-plugin-react-hooks, eslint-plugin-react-refresh, globals (+7 more)

### Community 162 - "Entity"
Cohesion: 0.12
Nodes (9): Entity, IEquatable, IReadOnlyCollection, List, AggregateRoot, DateTime, DomainEvent, IDomainEvent (+1 more)

### Community 163 - "ERP.Infrastructure.csproj"
Cohesion: 0.29
Nodes (6): BCrypt.Net-Next (4.2.0), Microsoft.AspNetCore.Authentication.JwtBearer (10.0.9), Serilog.AspNetCore (10.0.0), net10.0, System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk

### Community 164 - ".AddSalesModule"
Cohesion: 0.33
Nodes (4): ERP.Modules.Sales.Infrastructure, IConfiguration, IServiceCollection, DependencyInjection

### Community 165 - "IAuthService"
Cohesion: 0.17
Nodes (11): AdmLoginRequest, AllowAnonymous, CancellationToken, HttpPost, IActionResult, Task, AdmLoginRequest, AuthController (+3 more)

### Community 166 - "ERP.Identity.csproj"
Cohesion: 0.17
Nodes (10): Dapper (2.1.79), Microsoft.IdentityModel.Tokens (8.19.1), Oracle.EntityFrameworkCore (10.23.26200), net10.0, Microsoft.AspNetCore.Identity.EntityFrameworkCore (10.0.9), System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk, net10.0 (+2 more)

### Community 167 - "AuthService"
Cohesion: 0.22
Nodes (7): ERP.Infrastructure.Services, DateTime, AdmUser, CancellationToken, IConfiguration, Task, AuthService

### Community 169 - "actions.tsx"
Cohesion: 0.19
Nodes (12): ActionCard(), ActionsTab(), Add, Edit, KINDS, PERMS, ProcEditor(), Remove (+4 more)

### Community 170 - ".Eval"
Cohesion: 0.30
Nodes (4): Func, IReadOnlySet, JsonElement, UiLogic

### Community 171 - ".AddUiMetadata"
Cohesion: 0.40
Nodes (3): IConfiguration, IServiceCollection, MetadataServiceCollectionExtensions

### Community 172 - "menuRoutes.ts"
Cohesion: 0.18
Nodes (14): Hit, MenuSearch(), Props, MenuItem, MASTERS, MENU_ROUTES, NAME_ALIASES, nameVariants() (+6 more)

### Community 173 - "ERP.Modules.Purchase.Infrastructure.csproj"
Cohesion: 0.40
Nodes (4): net10.0, Microsoft.Extensions.Configuration.Abstractions (10.0.9), Microsoft.Extensions.DependencyInjection.Abstractions (10.0.9), Microsoft.NET.Sdk

### Community 174 - "CompaniesController"
Cohesion: 0.36
Nodes (7): CancellationToken, HttpGet, HttpPost, IActionResult, Task, CompaniesController, SelectCompanyRequest

### Community 175 - ".Flatten"
Cohesion: 0.29
Nodes (6): Sections, IEnumerable, KeyValuePair, JsonArray, JsonObject, TplRow

### Community 180 - "ICurrentUserService"
Cohesion: 0.13
Nodes (12): IHttpContextAccessor, CancellationToken, HttpGet, IActionResult, Task, DashboardController, Guid, ICurrentUserService (+4 more)

### Community 181 - ".CompileAsync"
Cohesion: 0.20
Nodes (8): Issues, SourceRow, Func, HashSet, IReadOnlySet, JsonElement, SrcBuild, SrcBuild

### Community 182 - "AdminController"
Cohesion: 0.44
Nodes (5): HttpGet, HttpPost, IActionResult, Task, AdminController

### Community 183 - "OmArea"
Cohesion: 0.12
Nodes (8): DateTime, OmArea, DateTime, OmCustCompPriceList, DateTime, OmCustPayType, DateTime, OmItemSubType

### Community 184 - "GetCompanyByIdQueryHandler"
Cohesion: 0.29
Nodes (7): CancellationToken, Task, GetCompanyByIdQuery, GetCompanyByIdQueryHandler, CompanyDto, CreateCompanyRequest, UpdateCompanyRequest

### Community 185 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, preview, test

### Community 186 - "Issues"
Cohesion: 0.29
Nodes (3): List, Issues, UiCompileResult

### Community 187 - ".MapResult"
Cohesion: 0.10
Nodes (18): ActionResult, ERP.Application.Companies.Queries.GetCompanyById, ERP.Application.Companies.Commands.CreateCompany, ERP.Application.Branches.Queries.GetBranches, ERP.Application.Branches.Commands.CreateBranch, ISender, ApiControllerBase, HttpGet (+10 more)

### Community 188 - "src/ERP.API/Program.cs"
Cohesion: 0.10
Nodes (12): ERP.API.Mcp, ERP.Modules.Purchase.Infrastructure, ERP.Application, HttpContext, IApplicationBuilder, string, McpApiKeyMiddleware, IServiceCollection (+4 more)

### Community 189 - "ERP.API.Tests.csproj"
Cohesion: 0.33
Nodes (5): Microsoft.NET.Test.Sdk (17.14.1), xunit (2.9.3), xunit.runner.visualstudio (3.1.4), net10.0, Microsoft.NET.Sdk

### Community 190 - ".BaseWhere"
Cohesion: 0.27
Nodes (7): P, DynamicParameters, GeneratedRegex, List, Regex, Varying, Where

### Community 191 - "src/ERP.Persistence/Services/IdentityService.cs"
Cohesion: 0.12
Nodes (9): ERP.Identity, ERP.Persistence.Services, ICustomQueryParameter, IDbCommand, IConfiguration, IServiceCollection, DependencyInjection, string (+1 more)

### Community 192 - "Branch"
Cohesion: 0.12
Nodes (6): ApplicationUser, AuditableEntity, Branch, Company, IdentityUser, IMultiTenant

### Community 194 - "assistant.ts"
Cohesion: 0.62
Nodes (5): AskErp(), api(), askErp(), AskResult, fetchSuggestions()

### Community 195 - ".Handle"
Cohesion: 0.22
Nodes (9): AbstractValidator, CreateBranchCommandValidator, CreateCompanyCommandValidator, CancellationToken, Guid, Task, CreateBranchCommand, CreateBranchCommandHandler (+1 more)

### Community 196 - "UiDesignerController"
Cohesion: 0.10
Nodes (24): Deps, FkInfo, Id, JavaScriptEncoder, JsonSerializerOptions, LookupTestRequest, Param, CancellationToken (+16 more)

### Community 197 - "frontend/package.json"
Cohesion: 0.40
Nodes (4): name, private, type, version

### Community 201 - "CustomerCompanies.tsx"
Cohesion: 0.24
Nodes (11): asNum(), asStr(), CustomerCompanies(), KEY_FIELDS, Nav, NAV_META, NAVS, addCustomerCompanyDivision() (+3 more)

## Knowledge Gaps
- **883 isolated node(s):** `node`, `ORACLE_USER`, `ORACLE_PASSWORD`, `ORACLE_CONNECT`, `ORACLE_MCP_ALLOW_WRITES` (+878 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **74 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ERPDbContext` connect `ERPDbContext` to `ERPDbContext`, `ControllerBase`, `MasterMcpService`, `MenuController`, `AuthService`, `CompaniesController`, `ICurrentUserService`, `OmArea`, `OtInvoiceItem`, `FmCurrency`, `AdmGroupMenuComp`, `.Ok`, `AdmUserFavMenu`, `FmMainAccount`, `.NotFound`, `FmDepartment`, `OmCustGroup`, `OmItem`, `FmDivision`, `FmExchangeRate`, `ERP.Domain.Entities`, `FmSubAccount`, `FmSubCurr`, `MasterController`, `OmCustGroupType`, `OmItemGroupDivision`, `OmSuppTerm`, `OmTerm`, `OtCustSaleRetItem`, `UiDataEngine`, `OmCountry`, `OmCustCompDivn`, `OmCustomer`, `OtGrExp`, `UiDesignerController`, `.BuildLinesAsync`, `MaterialReceiptController`, `OtInvoiceTax`, `OmCustPaymentTerm`, `OmExpense`, `OmItemType`, `ERP.SharedKernel`, `OmItemUom`, `OmPriceList`, `OmReason`, `OmSalesman`, `OmSalesmanComp`, `OmSalesmanCompDivn`, `OmSuppBank`, `ERP.Application.Common.Interfaces`, `OmSuppItem`, `OmSupplier`, `FmMainSub`, `OmTxnDivision`, `OsStkLedger`, `UiController`, `OtCustSaleRetTax`, `.SaveChangesAsync`, `SalesMastersController`, `OtGrTax`, `OtSoItem`, `UiPublisher`?**
  _High betweenness centrality (0.073) - this node is a cross-community bridge._
- **Why does `UiDataEngine` connect `UiDataEngine` to `.Run`, `UiDesignerController`, `ControllerBase`, `SrcPlan`, `.Eval`, `.CheckLookupsAsync`, `ERPDbContext`, `.SaveAsync`, `.BaseWhere`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **Why does `ERP.Application.Common.Interfaces` connect `ERP.Application.Common.Interfaces` to `ControllerBase`, `MenuController`, `src/ERP.Infrastructure/DependencyInjection.cs`, `.Handle`, `UiTableDictionary`, `IAuthService`, `AuthService`, `ICurrentUserService`, `GetCompanyByIdQueryHandler`, `Issues`, `src/ERP.Persistence/Services/IdentityService.cs`, `.Handle`, `MenusController`, `.NotFound`, `AiAssistant`, `UiFieldError`, `ERP.Domain.Entities`, `.SaveAsync`, `MaterialReceiptController`, `MetadataStore`, `AssistantController`, `.SaveChangesAsync`, `.BuildLinesAsync`, `UiPublisher`, `ERP.Contracts`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **What connects `node`, `ORACLE_USER`, `ORACLE_PASSWORD` to the rest of the system?**
  _883 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ERPDbContext` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
- **Should `TIDS_ERP_WEB/frontend/src/components/Login.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._
- **Should `lookup.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09268292682926829 - nodes in this community are weakly interconnected._