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

    public MenusController(IApplicationDbContext context)
    {
        _context = context;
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
    [HttpGet("groups/{groupId}/menus")]
    public async Task<IActionResult> GetGroupMenus(string groupId)
    {
        var ids = await _context.AdmGroupMenus
            .Where(x => x.GroupId == groupId)
            .Select(x => x.MenuId)
            .ToListAsync();
        return Ok(ids);
    }

    // ── Replace the group's menu assignment ─────────────────────────────
    [HttpPost("groups/{groupId}/menus")]
    public async Task<IActionResult> SaveGroupMenus(string groupId, [FromBody] SaveGroupMenusRequest req)
    {
        var existing = await _context.AdmGroupMenus.Where(x => x.GroupId == groupId).ToListAsync();
        _context.AdmGroupMenus.RemoveRange(existing);

        foreach (var menuId in req.MenuIds.Distinct())
            _context.AdmGroupMenus.Add(new AdmGroupMenu { GroupId = groupId, MenuId = menuId });

        await _context.SaveChangesAsync(default);
        return Ok(new { message = "Group menus saved.", count = req.MenuIds.Distinct().Count() });
    }
}

public class SaveGroupMenusRequest
{
    public List<string> MenuIds { get; set; } = new();
}
