using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ERP.Application.Common.Interfaces;
using ERP.Domain.Entities;

namespace ERP.API.Controllers;

/// <summary>
/// Menu management for SuperAdmins: assign menus (main + sub) to a menu group.
/// Reuses the same ADM_MENU tree logic as the user-navigation loader
/// (excludes MENU_ACTION_TYPE 'N'/'R', orders by MENU_DISP_SEQ_NO).
/// Assignments are stored in ADM_GROUP_MENU (the group's menu grant).
/// </summary>
[Authorize]
[ApiController]
[Route("api/[controller]")]
public class MenusController : ControllerBase
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUser;

    public MenusController(IApplicationDbContext context, ICurrentUserService currentUser)
    {
        _context = context;
        _currentUser = currentUser;
    }

    // ── Full menu catalogue as a flat list (main + sub, with level) ─────
    [HttpGet("tree")]
    public async Task<IActionResult> GetTree()
    {
        var all = (await _context.AdmMenus.ToListAsync())
            .Where(m => m.MenuActionType != "N" && m.MenuActionType != "R")
            .ToList();

        var byId = all.ToDictionary(m => m.MenuId, m => m);
        int Level(AdmMenu m)
        {
            var lvl = 1; var p = m.MenuParentId; var guard = 0;
            while (!string.IsNullOrEmpty(p) && p != "*" && byId.TryGetValue(p, out var parent) && guard++ < 20)
            { lvl++; p = parent.MenuParentId; }
            return lvl;
        }

        var menus = all
            .OrderBy(m => Level(m))
            .ThenBy(m => m.MenuDispSeqNo ?? 0)
            .ThenBy(m => m.MenuScrName)
            .Select(m => new
            {
                id = m.MenuId,
                name = m.MenuScrName,
                parentId = (m.MenuParentId == "*" ? null : m.MenuParentId),
                level = Level(m),
                // 'M' = container (can hold sub-menus); 'C' = form; 'R'/'N' are excluded above.
                actionType = m.MenuActionType,
            });
        return Ok(menus);
    }

    // ── Create a new menu (ADM_MENU). SuperAdmin only. ──────────────────
    // Superseded by the Menu Entry POST below, which takes the full MenuEntryDto.
    // Kept on its own route for any caller still posting the older shape — sharing
    // the bare [HttpPost] with that action made every create 500 (AmbiguousMatchException).
    [Authorize(Policy = "SuperAdmin")]
    [HttpPost("quick")]
    public async Task<IActionResult> CreateMenuQuick([FromBody] CreateMenuRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.MenuId)) return BadRequest("Menu ID is required.");
        if (string.IsNullOrWhiteSpace(req.MenuScrName)) return BadRequest("Screen name is required.");

        var menuId = req.MenuId.Trim().ToUpperInvariant();

        // Duplicate check without AnyAsync (Oracle renders its boolean result as a
        // bare FALSE literal → ORA-00904). Null-check a fetched id instead.
        var existing = await _context.AdmMenus
            .Where(m => m.MenuId == menuId).Select(m => m.MenuId).FirstOrDefaultAsync();
        if (existing != null) return Conflict($"A menu with ID '{menuId}' already exists.");

        // A blank/omitted parent means a top-level menu ('*' in the legacy schema).
        var parentId = string.IsNullOrWhiteSpace(req.MenuParentId) ? "*" : req.MenuParentId.Trim();
        if (parentId != "*")
        {
            var parentExists = await _context.AdmMenus
                .Where(m => m.MenuId == parentId).Select(m => m.MenuId).FirstOrDefaultAsync();
            if (parentExists == null) return BadRequest($"Parent menu '{parentId}' does not exist.");
        }

        _context.AdmMenus.Add(new AdmMenu
        {
            MenuId = menuId,
            MenuScrName = req.MenuScrName.Trim(),
            MenuParentId = parentId,
            MenuAction = string.IsNullOrWhiteSpace(req.MenuAction) ? null : req.MenuAction.Trim(),
            MenuActionType = string.IsNullOrWhiteSpace(req.MenuActionType) ? "F" : req.MenuActionType.Trim(),
            MenuDispSeqNo = req.MenuDispSeqNo,
            MenuBigYn = "N",
            MenuOthersYn = "N",
            MenuWebAcess = "Y",   // MENU_WEB_ACCES: shown in the web sidebar
        });
        await _context.SaveChangesAsync(default);

        return Ok(new { id = menuId, name = req.MenuScrName.Trim(), parentId = parentId == "*" ? null : parentId });
    }

    // ── Single menu (for the Menu Entry form) ───────────────────────────
    [HttpGet("{menuId}")]
    public async Task<IActionResult> GetMenu(string menuId)
    {
        var m = await _context.AdmMenus.FirstOrDefaultAsync(x => x.MenuId == menuId);
        return m is null ? NotFound() : Ok(ToEntryDto(m));
    }

    // ── Create a menu (Menu Entry · General tab) ────────────────────────
    [HttpPost]
    public async Task<IActionResult> CreateMenu([FromBody] MenuEntryDto dto)
    {
        var error = Validate(dto, isNew: true);
        if (error != null) return BadRequest(error);

        var id = dto.MenuId.Trim().ToUpperInvariant();

        // Avoid AnyAsync — the Oracle provider renders its boolean result as a
        // bare FALSE literal (ORA-00904). Null-check a fetched id instead.
        var existing = await _context.AdmMenus
            .Where(x => x.MenuId == id).Select(x => x.MenuId).FirstOrDefaultAsync();
        if (existing != null) return Conflict($"Menu '{id}' already exists.");

        var parentId = ResolveParentId(dto);
        if (parentId != "*")
        {
            var parent = await _context.AdmMenus
                .Where(x => x.MenuId == parentId).Select(x => x.MenuId).FirstOrDefaultAsync();
            if (parent == null) return BadRequest($"Parent menu '{parentId}' does not exist.");
        }

        var menu = new AdmMenu
        {
            MenuId = id,
            MenuScrName = dto.MenuScrName.Trim(),
            MenuActionType = dto.MenuActionType,
            MenuAction = dto.MenuAction,
            MenuParentId = parentId,
            MenuDispSeqNo = dto.MenuDispSeqNo ?? 1,
            MenuRemarks = dto.MenuRemarks,
            MenuHelpText1 = dto.MenuHelpText1,
            MenuHelpText2 = dto.MenuHelpText2,
            MenuWebAction = dto.MenuWebAction,
            // MENU_WEB_ACCES: a menu made here is for the web app, and its sidebar lists only 'Y'.
            MenuWebAcess = string.IsNullOrWhiteSpace(dto.MenuWebAcess) ? "Y" : dto.MenuWebAcess,
            MenuBigYn = "N",
            // (transaction fields applied below — they depend on the action type)
            MenuOthersYn = "N",
            MenuFrzFlag = "N",
            MenuCrUid = _currentUser.UserId ?? "SYSTEM",
            MenuCrDt = DateTime.Now,
        };

        ApplyTxn(menu, dto);

        _context.AdmMenus.Add(menu);
        await _context.SaveChangesAsync(default);
        return Ok(ToEntryDto(menu));
    }

    // ── Update a menu. The Menu ID is the key and is never changed. ──────
    [HttpPut("{menuId}")]
    public async Task<IActionResult> UpdateMenu(string menuId, [FromBody] MenuEntryDto dto)
    {
        var error = Validate(dto, isNew: false);
        if (error != null) return BadRequest(error);

        var menu = await _context.AdmMenus.FirstOrDefaultAsync(x => x.MenuId == menuId);
        if (menu is null) return NotFound();

        var parentId = ResolveParentId(dto);
        if (parentId == menuId) return BadRequest("A menu cannot be its own parent.");
        if (parentId != "*")
        {
            var parent = await _context.AdmMenus
                .Where(x => x.MenuId == parentId).Select(x => x.MenuId).FirstOrDefaultAsync();
            if (parent == null) return BadRequest($"Parent menu '{parentId}' does not exist.");
        }

        menu.MenuScrName = dto.MenuScrName.Trim();
        menu.MenuActionType = dto.MenuActionType;
        menu.MenuAction = dto.MenuAction;
        menu.MenuParentId = parentId;
        menu.MenuDispSeqNo = dto.MenuDispSeqNo ?? menu.MenuDispSeqNo;
        menu.MenuRemarks = dto.MenuRemarks;
        menu.MenuHelpText1 = dto.MenuHelpText1;
        menu.MenuHelpText2 = dto.MenuHelpText2;
        menu.MenuWebAction = dto.MenuWebAction;
        if (dto.MenuWebAcess != null) menu.MenuWebAcess = dto.MenuWebAcess;
        ApplyTxn(menu, dto);
        menu.MenuUpdUid = _currentUser.UserId ?? "SYSTEM";
        menu.MenuUpdDt = DateTime.Now;

        await _context.SaveChangesAsync(default);
        return Ok(ToEntryDto(menu));
    }

    // "Is Root?" maps to the legacy sentinel parent '*' (see frmMain.vb: START WITH MENU_PARENT_ID = '*').
    private static string ResolveParentId(MenuEntryDto dto) =>
        dto.IsRoot ? "*" : (dto.MenuParentId ?? "").Trim().ToUpperInvariant();

    /// <summary>
    /// Transaction linkage only means something for a Form ('C') menu. Changing a
    /// menu to any other action type clears the stale values rather than leaving
    /// them orphaned on the row.
    /// </summary>
    private static void ApplyTxn(AdmMenu menu, MenuEntryDto dto)
    {
        var isForm = dto.MenuActionType == "C";
        menu.MenuTxnModule = isForm ? NormalizeModule(dto.MenuTxnModule) : null;
        menu.MenuTxnType = isForm ? Blank(dto.MenuTxnType) : null;
        menu.MenuTxnCode = isForm ? Blank(dto.MenuTxnCode) : null;

        static string? Blank(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();
    }

    private static string? Validate(MenuEntryDto dto, bool isNew)
    {
        if (isNew && string.IsNullOrWhiteSpace(dto.MenuId)) return "Menu ID is required.";
        if (isNew && dto.MenuId.Trim().Length > 10) return "Menu ID cannot exceed 10 characters.";
        if (string.IsNullOrWhiteSpace(dto.MenuScrName)) return "Screen Name is required.";
        if (dto.MenuScrName.Trim().Length > 50) return "Screen Name cannot exceed 50 characters.";
        if (string.IsNullOrWhiteSpace(dto.MenuActionType)) return "Action Type is required.";
        if (!new[] { "M", "C", "R", "N" }.Contains(dto.MenuActionType)) return "Invalid Action Type.";
        if (!dto.IsRoot && string.IsNullOrWhiteSpace(dto.MenuParentId))
            return "Menu Parent Id is required (or tick Is Root).";
        // Transaction linkage is optional, but must be internally consistent when used.
        if (dto.MenuActionType == "C" && !string.IsNullOrWhiteSpace(dto.MenuTxnModule))
        {
            if (NormalizeModule(dto.MenuTxnModule) == null)
                return "Module must be Finance or Operation.";
            if (string.IsNullOrWhiteSpace(dto.MenuTxnType))
                return "Transaction Type is required when a module is selected.";
        }
        else if (dto.MenuActionType == "C" && !string.IsNullOrWhiteSpace(dto.MenuTxnType))
            return "Select a module (Finance or Operation) for the transaction type.";
        return null;
    }

    private static MenuEntryDto ToEntryDto(AdmMenu m) => new()
    {
        MenuId = m.MenuId,
        MenuScrName = m.MenuScrName,
        MenuActionType = m.MenuActionType,
        MenuAction = m.MenuAction,
        MenuParentId = m.MenuParentId,
        IsRoot = m.MenuParentId == "*",
        MenuDispSeqNo = m.MenuDispSeqNo,
        MenuRemarks = m.MenuRemarks,
        MenuHelpText1 = m.MenuHelpText1,
        MenuHelpText2 = m.MenuHelpText2,
        MenuWebAction = m.MenuWebAction,
        MenuWebAcess = m.MenuWebAcess,
        MenuTxnModule = m.MenuTxnModule,
        MenuTxnType = m.MenuTxnType,
        MenuTxnCode = m.MenuTxnCode,
    };

    // ── Transaction lookups for the Menu Entry form ─────────────────────
    // Two parallel legacy hierarchies, selected by module:
    //   O(peration) → OM_TXN_TYPE  → OM_TXN
    //   F(inance)   → FM_TRANS_TYPE → FM_TRANSACTION (only rows mapped to an
    //                 operation txn, i.e. TRAN_OP_TXN_CODE IS NOT NULL)
    [HttpGet("txn-types/{module}")]
    public async Task<IActionResult> GetTxnTypes(string module)
    {
        var m = NormalizeModule(module);
        if (m == null) return BadRequest("Module must be 'F' (Finance) or 'O' (Operation).");

        var rows = m == "O"
            ? await _context.OmTxnTypes.OrderBy(t => t.TtDesc)
                .Select(t => new TxnLookupDto { Code = t.TtCode, Name = t.TtDesc }).ToListAsync()
            : await _context.FmTransTypes.OrderBy(t => t.FttName)
                .Select(t => new TxnLookupDto { Code = t.FttCode, Name = t.FttName }).ToListAsync();
        return Ok(rows);
    }

    [HttpGet("txn-codes/{module}/{txnType}")]
    public async Task<IActionResult> GetTxnCodes(string module, string txnType)
    {
        var m = NormalizeModule(module);
        if (m == null) return BadRequest("Module must be 'F' (Finance) or 'O' (Operation).");

        List<TxnLookupDto> rows;
        if (m == "O")
        {
            rows = await _context.OmTxns.Where(t => t.TxnType == txnType).OrderBy(t => t.TxnName)
                .Select(t => new TxnLookupDto { Code = t.TxnCode, Name = t.TxnName }).ToListAsync();
        }
        else
        {
            // Finance codes exclude anything that already exists as an Operation txn
            // (those belong to the Operation module and would be duplicates). Only
            // non-null OM_TXN codes count — matching the SQL's IS NOT NULL guard.
            var opCodes = await _context.OmTxns.Where(t => t.TxnCode != null)
                .Select(t => t.TxnCode).ToListAsync();
            rows = await _context.FmTransactions
                .Where(t => t.TranType == txnType && !opCodes.Contains(t.TranCode))
                .OrderBy(t => t.TranName)
                .Select(t => new TxnLookupDto { Code = t.TranCode, Name = t.TranName }).ToListAsync();
        }
        return Ok(rows);
    }

    private static string? NormalizeModule(string? module) =>
        module?.Trim().ToUpperInvariant() switch { "F" => "F", "O" => "O", _ => null };

    // ── Menu groups (master), with assigned-menu count ──────────────────
    [HttpGet("groups")]
    public async Task<IActionResult> GetGroups()
    {
        var counts = (await _context.AdmGroupMenus.ToListAsync())
            .GroupBy(x => x.GroupId)
            .ToDictionary(g => g.Key, g => g.Count());

        var groups = (await _context.AdmGroups.OrderBy(g => g.GroupName).ToListAsync())
            .Select(g => new { id = g.GroupId, name = g.GroupName, count = counts.TryGetValue(g.GroupId, out var c) ? c : 0 });
        return Ok(groups);
    }

    // ── Menus currently assigned to a group ─────────────────────────────
    // "Assigned" = a row exists AND view access is granted. Revoked menus keep
    // their row (with GM_ALLOW_VIEW = 'N') so history is never lost.
    [HttpGet("groups/{groupId}/menus")]
    public async Task<IActionResult> GetGroupMenus(string groupId)
    {
        var ids = (await _context.AdmGroupMenus
                .Where(x => x.GroupId == groupId)
                .ToListAsync())
            .Where(x => IsY(x.AllowView))
            .Select(x => x.MenuId)
            .ToList();
        return Ok(ids);
    }

    // ── Update the group's menu assignment (diff — preserves permission flags) ──
    // Newly-ticked menus default to View=Y (least privilege); un-ticked menus are
    // removed. Existing rows are left untouched so their GM_ALLOW_* flags survive.
    [HttpPost("groups/{groupId}/menus")]
    public async Task<IActionResult> SaveGroupMenus(string groupId, [FromBody] SaveGroupMenusRequest req)
    {
        var desired = req.MenuIds.Distinct().ToHashSet();
        var existing = await _context.AdmGroupMenus.Where(x => x.GroupId == groupId).ToListAsync();
        var existingIds = existing.Select(x => x.MenuId).ToHashSet();

        var uid = _currentUser.UserId ?? "SYSTEM";
        var now = DateTime.Now;

        // Un-ticked menus: revoke access by setting the flags to 'N'. The row and its
        // audit history are KEPT — legacy rows are never deleted from ADM_GROUP_MENU.
        foreach (var row in existing.Where(x => !desired.Contains(x.MenuId) && IsY(x.AllowView)))
        {
            row.AllowView = "N";
            row.UpdUid = uid;
            row.UpdDt = now;
        }

        // Re-ticked menus that already have a row: restore visibility, keep their other flags.
        foreach (var row in existing.Where(x => desired.Contains(x.MenuId) && !IsY(x.AllowView)))
        {
            row.AllowView = "Y";
            row.UpdUid = uid;
            row.UpdDt = now;
        }

        // Genuinely new menus: insert with least-privilege defaults (View only).
        foreach (var menuId in desired.Where(id => !existingIds.Contains(id)))
            _context.AdmGroupMenus.Add(new AdmGroupMenu
            {
                GroupId = groupId, MenuId = menuId,
                AllowView = "Y",
                CrUid = uid, CrDt = now,
            });

        await _context.SaveChangesAsync(default);
        return Ok(new { message = "Group menus saved.", count = desired.Count });
    }

    // ── Companies the admin can scope a grant to ────────────────────────
    [HttpGet("companies")]
    public async Task<IActionResult> GetCompanies()
    {
        var rows = await _context.FmCompanies.ToListAsync();
        var companies = rows
            .Where(c => !IsY(c.CompFrzFlag))
            .OrderBy(c => c.CompName)
            .Select(c => new { code = c.CompCode, name = c.CompName });
        return Ok(companies);
    }

    /// <summary>
    /// Sentinel for "every company". Not a possible COMP_CODE — that column is
    /// VARCHAR2(3), so a real code could otherwise collide with a word like "ALL".
    /// </summary>
    private const string AllCompanies = "__ALL__";

    private async Task<List<string>> CompanyCodesAsync()
    {
        var rows = await _context.FmCompanies.ToListAsync();
        return rows.Where(c => !IsY(c.CompFrzFlag)).Select(c => c.CompCode).ToList();
    }

    // ── Menus granted to a group WITHIN one company (ADM_GROUP_MENU_COMP) ──
    // This is the table the runtime menu loader actually reads, so a grant only
    // takes effect once it exists here for the user's active company.
    [HttpGet("groups/{groupId}/companies/{compCode}/menus")]
    public async Task<IActionResult> GetGroupCompanyMenus(string groupId, string compCode)
    {
        var rows = await _context.AdmGroupMenuComps
            .Where(x => x.GroupId == groupId)
            .ToListAsync();

        if (compCode != AllCompanies)
            return Ok(rows.Where(x => x.CompCode == compCode).Select(x => x.MenuId).ToList());

        // "All companies" shows only what is granted in EVERY company — anything
        // ticked here is genuinely universal, and a menu granted in just one company
        // must not appear ticked.
        var companies = await CompanyCodesAsync();
        if (companies.Count == 0) return Ok(new List<string>());

        var ids = rows
            .GroupBy(x => x.MenuId)
            .Where(g => companies.All(c => g.Any(x => x.CompCode == c)))
            .Select(g => g.Key)
            .ToList();
        return Ok(ids);
    }

    [HttpPost("groups/{groupId}/companies/{compCode}/menus")]
    public async Task<IActionResult> SaveGroupCompanyMenus(string groupId, string compCode, [FromBody] SaveGroupMenusRequest req)
    {
        var desired = req.MenuIds.Distinct().ToHashSet();
        var targets = compCode == AllCompanies
            ? await CompanyCodesAsync()
            : new List<string> { compCode };
        if (targets.Count == 0) return BadRequest("No companies available.");

        var existing = await _context.AdmGroupMenuComps
            .Where(x => x.GroupId == groupId && targets.Contains(x.CompCode))
            .ToListAsync();

        var uid = _currentUser.UserId ?? "SYSTEM";
        var now = DateTime.Now;

        // ADM_GROUP_MENU_COMP carries no freeze flag, so an un-ticked menu has to be
        // removed — there is no flag to clear. Only the targeted companies' rows are
        // touched; a company outside the selection keeps its grants.
        var remove = existing.Where(x => !desired.Contains(x.MenuId)).ToList();
        if (remove.Count > 0) _context.AdmGroupMenuComps.RemoveRange(remove);

        foreach (var comp in targets)
        {
            var have = existing.Where(x => x.CompCode == comp).Select(x => x.MenuId).ToHashSet();
            foreach (var menuId in desired.Where(id => !have.Contains(id)))
                _context.AdmGroupMenuComps.Add(new AdmGroupMenuComp
                {
                    GroupId = groupId, MenuId = menuId, CompCode = comp,
                    CrUid = uid, CrDt = now,
                });
        }

        await _context.SaveChangesAsync(default);
        return Ok(new
        {
            message = targets.Count == 1 ? "Company menus saved." : $"Saved for {targets.Count} companies.",
            count = desired.Count,
        });
    }

    // ── Companies ONE menu is granted in, for a group ───────────────────
    // The mirror of the bulk save above: that assigns many menus to one company,
    // this assigns one menu to many companies.
    [HttpGet("groups/{groupId}/menus/{menuId}/companies")]
    public async Task<IActionResult> GetMenuCompanies(string groupId, string menuId)
    {
        var codes = await _context.AdmGroupMenuComps
            .Where(x => x.GroupId == groupId && x.MenuId == menuId)
            .Select(x => x.CompCode)
            .ToListAsync();
        return Ok(codes);
    }

    [HttpPut("groups/{groupId}/menus/{menuId}/companies")]
    public async Task<IActionResult> SaveMenuCompanies(string groupId, string menuId, [FromBody] SaveMenuCompaniesRequest req)
    {
        var desired = req.CompCodes.Distinct().ToHashSet();
        var existing = await _context.AdmGroupMenuComps
            .Where(x => x.GroupId == groupId && x.MenuId == menuId)
            .ToListAsync();

        var uid = _currentUser.UserId ?? "SYSTEM";
        var now = DateTime.Now;

        // No freeze flag on this table, so a removed company means deleting its row.
        var remove = existing.Where(x => !desired.Contains(x.CompCode)).ToList();
        if (remove.Count > 0) _context.AdmGroupMenuComps.RemoveRange(remove);

        var have = existing.Select(x => x.CompCode).ToHashSet();
        foreach (var comp in desired.Where(c => !have.Contains(c)))
            _context.AdmGroupMenuComps.Add(new AdmGroupMenuComp
            {
                GroupId = groupId, MenuId = menuId, CompCode = comp,
                CrUid = uid, CrDt = now,
            });

        await _context.SaveChangesAsync(default);
        return Ok(new { message = "Menu companies saved.", count = desired.Count });
    }

    // ── Permission flags for every menu assigned to a group ─────────────
    // Oracle SQL has no boolean type, so the CHAR(1) 'Y'/'N' flags are mapped to
    // booleans in memory — projecting the comparison into SELECT yields ORA-00904.
    [HttpGet("groups/{groupId}/permissions")]
    public async Task<IActionResult> GetGroupPermissions(string groupId)
    {
        var rows = (await _context.AdmGroupMenus
                .Where(x => x.GroupId == groupId)
                .ToListAsync())
            .Select(x => new MenuPermissionDto
            {
                MenuId = x.MenuId,
                Insert = IsY(x.AllowInsert),
                Update = IsY(x.AllowUpdate),
                Delete = IsY(x.AllowDelete),
                View   = IsY(x.AllowView),
                Print  = IsY(x.AllowPrint),
                Mail   = IsY(x.AllowMail),
                Export = IsY(x.AllowExport),
            })
            .ToList();
        return Ok(rows);
    }

    // CHAR(1) columns can come back padded/lower-case; normalise before comparing.
    private static bool IsY(string? flag) =>
        string.Equals(flag?.Trim(), "Y", StringComparison.OrdinalIgnoreCase);

    // ── Save the 7 permission flags for one (group, menu) — upsert ──────
    [HttpPut("groups/{groupId}/menus/{menuId}/permissions")]
    public async Task<IActionResult> SaveMenuPermissions(string groupId, string menuId, [FromBody] MenuPermissionDto p)
    {
        var uid = _currentUser.UserId ?? "SYSTEM";
        var now = DateTime.Now;
        string YN(bool b) => b ? "Y" : "N";

        var row = await _context.AdmGroupMenus
            .FirstOrDefaultAsync(x => x.GroupId == groupId && x.MenuId == menuId);

        if (row == null)
        {
            row = new AdmGroupMenu { GroupId = groupId, MenuId = menuId, CrUid = uid, CrDt = now };
            _context.AdmGroupMenus.Add(row);
        }
        else
        {
            row.UpdUid = uid;
            row.UpdDt = now;
        }

        row.AllowInsert = YN(p.Insert);
        row.AllowUpdate = YN(p.Update);
        row.AllowDelete = YN(p.Delete);
        row.AllowView   = YN(p.View);
        row.AllowPrint  = YN(p.Print);
        row.AllowMail   = YN(p.Mail);
        row.AllowExport = YN(p.Export);

        await _context.SaveChangesAsync(default);
        return Ok(new { message = "Permissions saved." });
    }
}

public class SaveMenuCompaniesRequest
{
    public List<string> CompCodes { get; set; } = new();
}

public class SaveGroupMenusRequest
{
    public List<string> MenuIds { get; set; } = new();
}

/// <summary>
/// The Menu Entry "General" tab (mirrors the legacy desktop ERPMenu screen).
/// Action types follow frmMain.vb: M = Menu (container), C = Form/command,
/// R = Report, N = None. 'R' and 'N' are excluded from the navigation tree.
/// </summary>
public class MenuEntryDto
{
    public bool IsRoot { get; set; }
    public string MenuId { get; set; } = string.Empty;
    public string MenuScrName { get; set; } = string.Empty;
    public string? MenuActionType { get; set; }
    public string? MenuAction { get; set; }
    public string? MenuParentId { get; set; }
    public string? MenuRemarks { get; set; }
    public int? MenuDispSeqNo { get; set; }
    public string? MenuHelpText1 { get; set; }
    public string? MenuHelpText2 { get; set; }
    public string? MenuWebAction { get; set; }
    public string? MenuWebAcess { get; set; }

    // Form menus only — 'F' Finance / 'O' Operation, plus the chosen type and code.
    public string? MenuTxnModule { get; set; }
    public string? MenuTxnType { get; set; }
    public string? MenuTxnCode { get; set; }
}

/// <summary>A transaction type or code option for the Menu Entry dropdowns.</summary>
public class TxnLookupDto
{
    public string? Code { get; set; }
    public string? Name { get; set; }
}

public class CreateMenuRequest
{
    public string MenuId { get; set; } = string.Empty;
    public string MenuScrName { get; set; } = string.Empty;
    public string? MenuParentId { get; set; }
    public string? MenuAction { get; set; }
    public string? MenuActionType { get; set; }
    public int? MenuDispSeqNo { get; set; }
}

public class MenuPermissionDto
{
    public string MenuId { get; set; } = string.Empty;
    public bool Insert { get; set; }
    public bool Update { get; set; }
    public bool Delete { get; set; }
    public bool View { get; set; }
    public bool Print { get; set; }
    public bool Mail { get; set; }
    public bool Export { get; set; }
}
