# Graph Report - new-session-e1f8f9  (2026-11-03)

## Corpus Check
- 335 files · ~458,066 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3431 nodes · 7376 edges · 240 communities (167 shown, 73 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 456 edges (avg confidence: 0.79)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `7f77f065`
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
- OtGrExp
- OmCustPaymentTerm
- OtInvoiceTax
- OmItemGroup
- OmItemSubGroup
- OmItemType
- npm
- npx
- rules/graphify.md
- CLAUDE.md
- corepack
- OmItemUom
- OmPriceList
- OmReason
- OmSalesmanComp
- MasterApi
- OmSalesmanCompDivn
- OmSuppBank
- OmSuppItem
- OmSupplier
- OtCustSaleRetTax
- OtGrHead
- OtGrTax
- FmMainSub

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

## Communities (240 total, 73 thin omitted)

### Community 0 - "AggregateRoot"
Cohesion: 0.29
Nodes (4): AggregateRoot, AuditableEntity, IMultiTenant, Entity

### Community 1 - "TIDS_ERP_WEB/frontend/src/components/Login.tsx"
Cohesion: 0.10
Nodes (13): [error, setError], handleSubmit(), [loading, setLoading], [password, setPassword], passwordError, [remember, setRemember], [showPass, setShowPass], [success, setSuccess] (+5 more)

### Community 2 - "lookup.tsx"
Cohesion: 0.15
Nodes (17): DepRow, FillAdder(), FillRow, Filter, LookupLinks(), LookupWizard(), NewLookup, OPS (+9 more)

### Community 3 - "AuthService"
Cohesion: 0.20
Nodes (5): AdmLoginRequest, AuthController, GeneratePasswordRequest, AuthService, IAuthService

### Community 4 - ".BuildReviewAsync"
Cohesion: 0.25
Nodes (8): KeyValuePair, Review, Sections, IEnumerable, Dictionary, JsonArray, JsonObject, TplRow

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
Nodes (25): Fold(), Group(), Segment(), TextIn(), Toggle(), formulaInputs(), guessLabel(), Add (+17 more)

### Community 13 - "TIDS_ERP_WEB/frontend/src/components/Dashboard.tsx"
Cohesion: 0.50
Nodes (3): data, Icon, stats

### Community 70 - "Node.js Changelog"
Cohesion: 0.01
Nodes (315): 2009.06.11, Version 0.0.3, 2009.06.13, Version 0.0.4, 2009.06.18, Version 0.0.5, 2009.06.24, Version 0.0.6, 2009.06.30, Version 0.1.0, 2009.07.27, Version 0.1.1, 2009.08.01, Version 0.1.2, 2009.08.06, Version 0.1.3 (+307 more)

### Community 71 - ".Ok"
Cohesion: 0.06
Nodes (53): AddCustCompDivnDto, ItemSnap, HttpGet, HttpPost, IActionResult, List, Task, AdminController (+45 more)

### Community 72 - ".FindPart"
Cohesion: 0.11
Nodes (18): Alias, BExtra, BSection, BSlot, GenColumn, GridSlot, SqlBatch, BField (+10 more)

### Community 73 - "MenusController"
Cohesion: 0.08
Nodes (28): Authorize, HttpGet, HttpPost, HttpPut, IActionResult, List, string, Task (+20 more)

### Community 74 - "CompaniesController"
Cohesion: 0.33
Nodes (7): CancellationToken, HttpGet, HttpPost, IActionResult, Task, CompaniesController, SelectCompanyRequest

### Community 75 - ".SaveChangesAsync"
Cohesion: 0.19
Nodes (5): AbstractValidator, CreateBranchCommandHandler, CreateBranchCommandValidator, CreateCompanyCommandHandler, CreateCompanyCommandValidator

### Community 76 - "SalesInvoice.tsx"
Cohesion: 0.07
Nodes (73): ItemUomPicker(), Props, asStr(), creditLimitOf(), CSV_COLS, csvCell(), DATE_PRESETS, DateFilterModal() (+65 more)

### Community 77 - "AiAssistant"
Cohesion: 0.14
Nodes (18): Description, McpServerTool, CancellationToken, IConfiguration, IHttpClientFactory, ILogger, IReadOnlyList, List (+10 more)

### Community 78 - "SalesReturn.tsx"
Cohesion: 0.08
Nodes (50): asStr(), csvCell(), DATE_PRESETS, DateFilterModal(), DatePreset, dateRangeFor(), emptyHeader(), formatPrettyDate() (+42 more)

### Community 79 - "UiHookContext"
Cohesion: 0.07
Nodes (46): Fields, Action, Func, GeneratedRegex, HashSet, IDictionary, IEnumerable, IReadOnlyDictionary (+38 more)

### Community 80 - "ERP.Domain.Entities"
Cohesion: 0.05
Nodes (32): ERP.Domain.Entities, ERP.Identity, DbSet, IApplicationDbContext, AdmClient, AdmClientMenu, AdmCompanyMenu, AdmGroup (+24 more)

### Community 81 - "master.ts"
Cohesion: 0.16
Nodes (28): asStr(), blankRow(), DivisionDepartments(), KEY_FIELDS, asStr(), ItemGroupChildren(), Tab, asStr() (+20 more)

### Community 82 - "adapter.ts"
Cohesion: 0.12
Nodes (27): MetaFormRoute(), MetaListRoute(), useScreen(), MasterPage, FieldType, MasterColumnConfig, seed(), today() (+19 more)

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
Cohesion: 0.17
Nodes (20): asStr(), Cell(), emptyForm(), FieldInput(), groupFields(), Lines, MasterForm(), MasterPage() (+12 more)

### Community 88 - "menus.ts"
Cohesion: 0.14
Nodes (34): blank(), MenuEntryForm(), Props, toOptions(), emptyPerm(), MenuManagement(), PERM_FIELDS, PermKey (+26 more)

### Community 89 - "UiDataEngine"
Cohesion: 0.12
Nodes (18): ConditionalWeakTable, Action, Dictionary, Error, Func, IEnumerable, IMemoryCache, int (+10 more)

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
Cohesion: 0.22
Nodes (9): P, CancellationToken, DynamicParameters, IDictionary, List, Task, UiDataResult, UiRequestCtx (+1 more)

### Community 94 - "UiDesignerController"
Cohesion: 0.11
Nodes (23): GenerateRequest, RowRequest, CancellationToken, Dictionary, DynamicParameters, GeneratedRegex, GenFk, HttpDelete (+15 more)

### Community 95 - "frontend/src/components/MainLayout.tsx"
Cohesion: 0.09
Nodes (34): cacheKeyFor(), hrefFor(), MainLayout(), MenuNode, readMenuCache(), writeMenuCache(), Hit, MenuSearch() (+26 more)

### Community 96 - ".NotFound"
Cohesion: 0.05
Nodes (53): CancellationToken, DateTime, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult, lines (+45 more)

### Community 97 - "UiDesignerController"
Cohesion: 0.17
Nodes (16): LayoutOrError, ReviewApplyRequest, SaveTemplateRequest, List, Body, CancellationToken, HttpDelete, HttpGet (+8 more)

### Community 98 - "ScreenDesigner.tsx"
Cohesion: 0.07
Nodes (34): Add, addRow(), camel(), Change, dropRow(), Edit, FieldsTab(), GROUPS (+26 more)

### Community 99 - "MaterialReceipt.tsx"
Cohesion: 0.20
Nodes (20): asStr(), MaterialReceipt(), money(), MrvForm(), num(), Opt, today(), api() (+12 more)

### Community 100 - "MetadataStore"
Cohesion: 0.11
Nodes (20): DocRow, IServiceScopeFactory, SemaphoreSlim, Snapshot, CancellationToken, DateTime, ILogger, IReadOnlyCollection (+12 more)

### Community 101 - "UserManagement.tsx"
Cohesion: 0.17
Nodes (23): DivOpt, EditTarget, emptyForm(), LocOpt, UserFormModal(), UserManagement(), api(), CompanyOpt (+15 more)

### Community 102 - "ERP.SharedKernel"
Cohesion: 0.10
Nodes (14): ERP.SharedKernel, Guid, Branch, Guid, IReadOnlyCollection, List, Company, DateTime (+6 more)

### Community 103 - "WebAuthnController"
Cohesion: 0.18
Nodes (15): AuthenticatorAssertionRawResponse, AuthenticatorAttestationRawResponse, IFido2, AllowAnonymous, Authorize, HttpDelete, HttpGet, HttpPost (+7 more)

### Community 104 - "companies.ts"
Cohesion: 0.15
Nodes (23): CompanySwitcher(), initials(), Props, asStr(), buildRevenue(), CompanyRevenue(), api(), Company (+15 more)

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

### Community 109 - "UiScreenDef"
Cohesion: 0.19
Nodes (20): SourceRow, Dictionary, SrcBuild, IReadOnlyDictionary, IReadOnlyList, JsonElement, LocalText, UiActionDef (+12 more)

### Community 110 - "ERP.Application.Common.Interfaces"
Cohesion: 0.14
Nodes (9): ERP.API.Controllers, ERP.API.Metadata, ERP.Persistence.Services, ERP.Persistence, ERP.Application.Common.Interfaces, ERP.API.Masters, IConfiguration, IServiceCollection (+1 more)

### Community 111 - "Metadata-Driven UI — Plan"
Cohesion: 0.09
Nodes (22): 10. Phases, 11. Data change vs. code change, after this work, 12. Risks, 13. Decisions needed before Phase 0, 1. What the research found, 2. Design principles, 3. Architecture, 4.1 Authoring tables (+14 more)

### Community 112 - "generate.mjs"
Cohesion: 0.10
Nodes (17): ALIASES, backend, HOOKS, ids, js(), lookupFor(), lookups, masterKeys (+9 more)

### Community 113 - "MCP Integration — How It Works"
Cohesion: 0.09
Nodes (20): 1. ERP‑as‑MCP‑server (`ErpMcpTools`), 2. Oracle developer MCP (`tools/oracle-mcp`), 3. The shared tool surface (used by both #1 and the in‑app chat), Configuration (`.mcp.json`), Configuration reference, File map, `IAiAssistant` — whitelisted reports, `IAiChat` — free‑form chat with *proposed* creates (+12 more)

### Community 114 - "designer.ts"
Cohesion: 0.07
Nodes (49): TableInput(), Modal(), KIND, ReviewDialog(), SaveTemplateDialog(), TemplatesManager(), Choice, ICONS (+41 more)

### Community 115 - "compilerOptions"
Cohesion: 0.10
Nodes (20): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, moduleResolution, noEmit (+12 more)

### Community 116 - "UiController"
Cohesion: 0.26
Nodes (12): PublishRequest, Authorize, CancellationToken, DateTime, HttpGet, HttpPost, IActionResult, IConfiguration (+4 more)

### Community 117 - "chat.ts"
Cohesion: 0.17
Nodes (12): ChatErp(), api(), ChatReply, ChatTurn, confirmCreate(), ConfirmResult, CreatePlan, sendChat() (+4 more)

### Community 118 - "MasterDef"
Cohesion: 0.20
Nodes (8): Label, Field, IReadOnlyDictionary, IReadOnlyList, Type, MasterDef, MasterField, MasterRegistry

### Community 119 - "GetCompanyByIdQueryHandler"
Cohesion: 0.29
Nodes (7): ERP.Application.Companies.Queries.GetCompanyById, ERP.Application.Companies.Commands.CreateCompany, CancellationToken, Task, GetCompanyByIdQuery, GetCompanyByIdQueryHandler, CompanyDto

### Community 121 - "Result"
Cohesion: 0.42
Nodes (5): Task, IIdentityService, AuthResponse, Error, Result

### Community 122 - "UiResolver.cs"
Cohesion: 0.11
Nodes (16): JavaScriptEncoder, JsonSerializerOptions, UiMenuLink, UiJson, ClientAction, ClientField, ClientFlag, ClientList (+8 more)

### Community 123 - "UiPublisher"
Cohesion: 0.23
Nodes (10): CancellationToken, DateTime, ILogger, IReadOnlyList, string, Task, ActiveRow, UiPublishedVersion (+2 more)

### Community 124 - "DapperSqlQuery"
Cohesion: 0.23
Nodes (12): CommandDefinition, IDbConnection, IDbTransaction, CancellationToken, DataTable, ERPDbContext, Func, IReadOnlyDictionary (+4 more)

### Community 125 - "GetBranchesQueryHandler"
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

### Community 130 - ".Run"
Cohesion: 0.28
Nodes (11): CancellationToken, Dictionary, Func, HttpDelete, HttpGet, HttpPost, HttpPut, IActionResult (+3 more)

### Community 131 - ".Success"
Cohesion: 0.22
Nodes (3): GetCompanyByIdQueryHandler, IdentityService, IIdentityService

### Community 132 - "TIDS ERP — MCP Integration"
Cohesion: 0.14
Nodes (13): 1. What it is, 2. Endpoint & URL, 3. Authentication, 4. Tools exposed, 5. Safety model, 6. Connecting a client, 7. Operations checklist, 8. Extending the tool surface (+5 more)

### Community 133 - "Screen Designer — create a screen and put it on a menu"
Cohesion: 0.07
Nodes (27): 10. Quick checklist, 1. Before you start, 2. Create the screen from a template, 2b. Design it visually (tab **Builder**), 2c. Buttons on a record (tab **Buttons**), 2d. What the screen does on save (tab **Behaviours**), 2e. Your own templates, 2f. Add a totals card (button **Totals card**) (+19 more)

### Community 134 - ".Create"
Cohesion: 0.28
Nodes (6): ERP.Application.Branches.Queries.GetBranches, HttpGet, HttpPost, IActionResult, Task, BranchController

### Community 135 - "ISqlQuery"
Cohesion: 0.14
Nodes (14): CancellationToken, HttpGet, IActionResult, Task, CancellationToken, HttpGet, IActionResult, Task (+6 more)

### Community 136 - "AuthService"
Cohesion: 0.42
Nodes (4): CancellationToken, IConfiguration, Task, AuthService

### Community 137 - "MasterMcpService"
Cohesion: 0.16
Nodes (10): Dictionary, IReadOnlyList, JsonElement, List, ok, PropertyInfo, result, Task (+2 more)

### Community 138 - "admin.ts"
Cohesion: 0.44
Nodes (10): AdminDashboard(), AdminUser, api(), Company, fetchAllMenus(), fetchCompanies(), fetchPermissions(), fetchUsersByCompany() (+2 more)

### Community 139 - "MenuController"
Cohesion: 0.22
Nodes (7): MenuDto, HttpGet, IActionResult, IEnumerable, Task, MenuController, MenuDto

### Community 140 - "ruleLogic.ts"
Cohesion: 0.13
Nodes (37): ActionCard(), FormulaEditor(), TokenInput(), BinOp, describeFormula(), Grid, logicToTokens(), Model (+29 more)

### Community 141 - "UiDesignerController"
Cohesion: 0.11
Nodes (24): BPlan, JsonNode, CancellationToken, ConcurrentDictionary, Func, GeneratedRegex, HttpGet, HttpPost (+16 more)

### Community 142 - "src/ERP.Infrastructure/DependencyInjection.cs"
Cohesion: 0.10
Nodes (14): ERP.Infrastructure.Security, ERP.Infrastructure.Services, ERP.Infrastructure, IHttpContextAccessor, IConfiguration, IServiceCollection, DependencyInjection, DateTime (+6 more)

### Community 143 - "ERP.Application.csproj"
Cohesion: 0.18
Nodes (9): AutoMapper (16.1.1), FluentValidation (12.1.1), FluentValidation.DependencyInjectionExtensions (12.1.1), Microsoft.EntityFrameworkCore (10.0.9), net10.0, MediatR (14.1.0), Microsoft.NET.Sdk, net10.0 (+1 more)

### Community 144 - "FavoritesController"
Cohesion: 0.26
Nodes (7): HttpDelete, HttpGet, HttpPost, IActionResult, Task, FavoritesController, PinRequest

### Community 145 - "MetaGrid.tsx"
Cohesion: 0.20
Nodes (17): asStr(), csvCell(), depField(), fmt(), MetaGrid(), minWidth(), num(), NUMERIC (+9 more)

### Community 146 - ".Handle"
Cohesion: 0.24
Nodes (8): GetBranchesQueryHandler, IRequestHandler, CancellationToken, Guid, Task, CreateCompanyCommand, CreateCompanyCommandHandler, CreateCompanyCommandValidator

### Community 147 - ".Add"
Cohesion: 0.25
Nodes (7): Params, Sql, DynamicParameters, int, IReadOnlyDictionary, SqlBatch, StringBuilder

### Community 148 - "index.mjs"
Cohesion: 0.20
Nodes (4): READ_TOOLS, server, transport, WRITE_TOOL

### Community 149 - "ReviewChange"
Cohesion: 0.25
Nodes (9): bool, object, Action, BField, int, List, string, Review (+1 more)

### Community 150 - "ControllerBase"
Cohesion: 0.20
Nodes (8): ControllerBase, MenuController, IWebHostEnvironment, string, InvoiceReportController, IWebHostEnvironment, string, SalesReturnReportController

### Community 151 - "ERP.slnx"
Cohesion: 0.24
Nodes (6): net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk

### Community 152 - "ERP.Modules.Sales.Application.csproj"
Cohesion: 0.22
Nodes (6): net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk, net10.0, Microsoft.NET.Sdk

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
Cohesion: 0.29
Nodes (3): ERPDbContext, IApplicationDbContext, IdentityDbContext

### Community 158 - "MetadataPoller"
Cohesion: 0.29
Nodes (5): BackgroundService, CancellationToken, Task, TimeSpan, MetadataPoller

### Community 159 - "strip_identity_column.py"
Cohesion: 0.33
Nodes (6): main(), Strip an identity column from an Oracle export script.  Exports from SQL Devel, Split a comma-separated list, ignoring commas inside quotes or brackets., Return (cleaned sql, statements changed, statements skipped)., split_top_level(), strip()

### Community 160 - "tids-oracle"
Cohesion: 0.29
Nodes (6): ORACLE_CONNECT, ORACLE_MCP_ALLOW_WRITES, ORACLE_PASSWORD, ORACLE_USER, node, tids-oracle

### Community 162 - "Entity"
Cohesion: 0.12
Nodes (9): Entity, IEquatable, IReadOnlyCollection, List, AggregateRoot, DateTime, DomainEvent, IDomainEvent (+1 more)

### Community 163 - "ERP.Infrastructure.csproj"
Cohesion: 0.29
Nodes (6): BCrypt.Net-Next (4.2.0), Microsoft.AspNetCore.Authentication.JwtBearer (10.0.9), Serilog.AspNetCore (10.0.0), net10.0, System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk

### Community 165 - "IAuthService"
Cohesion: 0.15
Nodes (11): AdmLoginRequest, AllowAnonymous, CancellationToken, HttpPost, IActionResult, Task, AdmLoginRequest, AuthController (+3 more)

### Community 166 - "ERP.Persistence.csproj"
Cohesion: 0.33
Nodes (5): Dapper (2.1.79), Oracle.EntityFrameworkCore (10.23.26200), net10.0, Microsoft.AspNetCore.Identity.EntityFrameworkCore (10.0.9), Microsoft.NET.Sdk

### Community 167 - "ERP.Identity.csproj"
Cohesion: 0.33
Nodes (5): Microsoft.IdentityModel.Tokens (8.19.1), net10.0, Microsoft.AspNetCore.Identity.EntityFrameworkCore (10.0.9), System.IdentityModel.Tokens.Jwt (8.19.1), Microsoft.NET.Sdk

### Community 169 - "actions.tsx"
Cohesion: 0.13
Nodes (17): ActionsTab(), Add, Edit, KINDS, PERMS, ProcEditor(), Remove, SOURCES (+9 more)

### Community 170 - ".Eval"
Cohesion: 0.30
Nodes (4): Func, IReadOnlySet, JsonElement, UiLogic

### Community 171 - ".AddUiMetadata"
Cohesion: 0.40
Nodes (3): IConfiguration, IServiceCollection, MetadataServiceCollectionExtensions

### Community 173 - "ERP.Modules.Purchase.Infrastructure.csproj"
Cohesion: 0.40
Nodes (4): net10.0, Microsoft.Extensions.Configuration.Abstractions (10.0.9), Microsoft.Extensions.DependencyInjection.Abstractions (10.0.9), Microsoft.NET.Sdk

### Community 174 - "ERP.Modules.Sales.Infrastructure.csproj"
Cohesion: 0.40
Nodes (4): net10.0, Microsoft.Extensions.Configuration.Abstractions (10.0.9), Microsoft.Extensions.DependencyInjection.Abstractions (10.0.9), Microsoft.NET.Sdk

### Community 180 - "ICurrentUserService"
Cohesion: 0.22
Nodes (7): CancellationToken, HttpGet, IActionResult, Task, DashboardController, Guid, ICurrentUserService

### Community 181 - "UiCompiler"
Cohesion: 0.05
Nodes (46): Issues, Source, CancellationToken, Field, Func, GeneratedRegex, HashSet, IReadOnlyDictionary (+38 more)

### Community 182 - "getToken"
Cohesion: 0.07
Nodes (33): GuestOnly(), MasterFormRoute(), MasterRoute(), MaterialReceipt, MenuManagement, RequireAuth(), RequireSuperAdmin(), SalesInvoice (+25 more)

### Community 183 - "OtInvoiceItem"
Cohesion: 0.10
Nodes (10): DateTime, FmCurrency, DateTime, FmDepartment, DateTime, OmArea, DateTime, OmCountry (+2 more)

### Community 187 - ".MapResult"
Cohesion: 0.21
Nodes (9): ActionResult, ISender, ApiControllerBase, Guid, HttpGet, HttpPost, IActionResult, Task (+1 more)

### Community 188 - "src/ERP.API/Program.cs"
Cohesion: 0.08
Nodes (16): ERP.Modules.Sales.Infrastructure, ERP.API.Mcp, ERP.Modules.Purchase.Infrastructure, ERP.Application, HttpContext, IApplicationBuilder, string, McpApiKeyMiddleware (+8 more)

### Community 190 - "SrcPlan"
Cohesion: 0.40
Nodes (5): Column, ParentField, IReadOnlyDictionary, IReadOnlyList, SrcPlan

### Community 191 - "OracleClobParameter"
Cohesion: 0.33
Nodes (4): ICustomQueryParameter, IDbCommand, string, OracleClobParameter

### Community 192 - "Branch"
Cohesion: 0.18
Nodes (5): ApplicationUser, AuditableEntity, Branch, IdentityUser, IMultiTenant

### Community 195 - ".Handle"
Cohesion: 0.31
Nodes (8): ERP.Application.Branches.Commands.CreateBranch, IRequest, CancellationToken, Guid, Task, CreateBranchCommand, CreateBranchCommandHandler, CreateBranchCommandValidator

### Community 198 - "ERP.Contracts"
Cohesion: 0.15
Nodes (9): ERP.Contracts, LoginRequest, RefreshTokenRequest, RegisterRequest, UserDto, CreateBranchRequest, UpdateBranchRequest, CreateCompanyRequest (+1 more)

### Community 201 - "CustomerCompanies.tsx"
Cohesion: 0.18
Nodes (11): asNum(), asStr(), CustomerCompanies(), KEY_FIELDS, Nav, NAV_META, NAVS, Props (+3 more)

### Community 208 - "ItemChildren.tsx"
Cohesion: 0.27
Nodes (8): asNum(), asStr(), ItemChildren(), NAV_META, Tab, today(), MasterExtraProps, PANELS

## Knowledge Gaps
- **854 isolated node(s):** `node`, `ORACLE_USER`, `ORACLE_PASSWORD`, `ORACLE_CONNECT`, `ORACLE_MCP_ALLOW_WRITES` (+849 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **73 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ERPDbContext` connect `ERPDbContext` to `MasterMcpService`, `OtGrItem`, `ControllerBase`, `ERPDbContext`, `OmUom`, `ICurrentUserService`, `OtInvoiceItem`, `AdmGroupMenu`, `FmCompany`, `FmDivision`, `FmExchangeRate`, `FmSubCurr`, `OmCity`, `OmCustComp`, `OmCustCompDivn`, `.Ok`, `FmMainAccount`, `CompaniesController`, `OmCustCompPriceList`, `OmCustCreditDiv`, `OmCustGroup`, `OmItemGroupDivision`, `OmItemSubType`, `ERP.Domain.Entities`, `OmSuppCategory`, `OmSuppTerm`, `MasterController`, `OmCustomer`, `OmTerm`, `OtCustSaleRetItem`, `OmCustPaymentTerm`, `OtGrExp`, `UiDataEngine`, `OmItemGroup`, `OmItemSubGroup`, `OmItemType`, `OtInvoiceTax`, `UiDesignerController`, `.NotFound`, `OmItemUom`, `OmPriceList`, `OmReason`, `ERP.SharedKernel`, `OmSalesmanComp`, `OmSalesmanCompDivn`, `OmSuppBank`, `OmSuppItem`, `OmSupplier`, `OtCustSaleRetTax`, `OtGrHead`, `OtGrTax`, `FmMainSub`, `UiController`, `OtInvoiceHead`, `UiPublisher`?**
  _High betweenness centrality (0.070) - this node is a cross-community bridge._
- **Why does `ERP.Application.Common.Interfaces` connect `ERP.Application.Common.Interfaces` to `MenuController`, `src/ERP.Infrastructure/DependencyInjection.cs`, `FavoritesController`, `.Handle`, `IAuthService`, `ICurrentUserService`, `UiCompiler`, `.Handle`, `ERP.Contracts`, `.Ok`, `MenusController`, `CompaniesController`, `AiAssistant`, `UiHookContext`, `ERP.Domain.Entities`, `.SaveAsync`, `.NotFound`, `MetadataStore`, `WebAuthnController`, `.RegisterAsync`, `AssistantController`, `GetCompanyByIdQueryHandler`, `GetBranchesQueryHandler`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Why does `ISqlQuery` connect `ISqlQuery` to `.NotFound`, `MetadataStore`, `.Ok`, `ERP.Application.Common.Interfaces`, `UiController`, `UiCompiler`, `ControllerBase`, `UiDataEngine`, `UiPublisher`, `DapperSqlQuery`, `.SaveAsync`, `UiDesignerController`?**
  _High betweenness centrality (0.017) - this node is a cross-community bridge._
- **What connects `node`, `ORACLE_USER`, `ORACLE_PASSWORD` to the rest of the system?**
  _854 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `TIDS_ERP_WEB/frontend/src/components/Login.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._
- **Should `ScreenBuilder.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08602150537634409 - nodes in this community are weakly interconnected._
- **Should `Node.js Changelog` be split into smaller, more focused modules?**
  _Cohesion score 0.006329113924050633 - nodes in this community are weakly interconnected._