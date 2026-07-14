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
            });
        return Ok(menus);
    }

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

public class SaveGroupMenusRequest
{
    public List<string> MenuIds { get; set; } = new();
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
