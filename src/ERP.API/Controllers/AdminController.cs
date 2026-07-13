using System;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ERP.Application.Common.Interfaces;
using ERP.Domain.Entities;
using System.Collections.Generic;

namespace ERP.API.Controllers;

[Authorize(Policy = "SuperAdmin")]
[ApiController]
[Route("api/[controller]")]
public class AdminController : ControllerBase
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUser;

    public AdminController(IApplicationDbContext context, ICurrentUserService currentUser)
    {
        _context = context;
        _currentUser = currentUser;
    }

    // ── Step 1: companies the SuperAdmin can configure ──────────────────
    [HttpGet("companies")]
    public async Task<IActionResult> GetCompanies()
    {
        var companies = await _context.FmCompanies
            .OrderBy(c => c.CompName)
            .Select(c => new { id = c.CompCode, name = c.CompName, clientId = c.ClientId })
            .ToListAsync();
        return Ok(companies);
    }

    // ── Step 2: users belonging to the chosen company (ADM_USER_COMP) ───
    [HttpGet("companies/{compCode}/users")]
    public async Task<IActionResult> GetUsersByCompany(string compCode)
    {
        var users = await (
            from uc in _context.AdmUserComps.Where(x => x.CompCode == compCode)
            join u in _context.AdmUsers on uc.UserId equals u.UserId
            orderby u.UserDesc
            select new { id = u.UserId, name = u.UserDesc, groupId = u.UserGroupId }
        ).ToListAsync();
        return Ok(users);
    }

    // ── The full menu catalogue ─────────────────────────────────────────
    [HttpGet("menus")]
    public async Task<IActionResult> GetAllMenus()
    {
        var menus = (await _context.AdmMenus
                .Where(m => m.MenuActionType != "N" && m.MenuActionType != "R")
                .ToListAsync())
            .OrderBy(m => m.MenuDispSeqNo ?? 0)
            .ThenBy(m => m.MenuScrName)
            .Select(m => new { id = m.MenuId, name = m.MenuScrName, parentId = m.MenuParentId })
            .ToList();
        return Ok(menus);
    }

    // ── Step 3a: current permissions for the user's group + company ─────
    // Stored in ADM_GROUP_MENU_COMP — exactly what frmMain.vb LoadCacheMenus reads.
    [HttpGet("permissions")]
    public async Task<IActionResult> GetPermissions([FromQuery] string compCode, [FromQuery] string userId)
    {
        var user = await _context.AdmUsers.FirstOrDefaultAsync(u => u.UserId == userId);
        if (user == null) return NotFound("User not found.");

        var menuIds = await _context.AdmGroupMenuComps
            .Where(x => x.CompCode == compCode && x.GroupId == user.UserGroupId)
            .Select(x => x.MenuId)
            .ToListAsync();

        return Ok(new { groupId = user.UserGroupId, menuIds });
    }

    // ── Step 3b: save the permissions for that group + company ──────────
    [HttpPost("permissions")]
    public async Task<IActionResult> SavePermissions([FromBody] SavePermissionsRequest request)
    {
        var user = await _context.AdmUsers.FirstOrDefaultAsync(u => u.UserId == request.UserId);
        if (user == null) return NotFound("User not found.");

        var groupId = user.UserGroupId;
        var compCode = request.CompCode;
        var uid = _currentUser.UserId ?? "SYSTEM";
        var now = DateTime.Now;

        // Replace the company-specific grant (ADM_GROUP_MENU_COMP) for this group + company.
        var existingComp = await _context.AdmGroupMenuComps
            .Where(x => x.CompCode == compCode && x.GroupId == groupId)
            .ToListAsync();
        _context.AdmGroupMenuComps.RemoveRange(existingComp);

        foreach (var menuId in request.MenuIds.Distinct())
        {
            _context.AdmGroupMenuComps.Add(new AdmGroupMenuComp
            {
                GroupId = groupId,
                MenuId = menuId,
                CompCode = compCode,
                CrUid = uid,
                CrDt = now,
            });
        }

        // Ensure the base group grant (ADM_GROUP_MENU) also has each menu, so the
        // legacy LoadCacheMenus join (ADM_GROUP_MENU ∩ ADM_GROUP_MENU_COMP) returns it.
        var existingGroupMenuIds = (await _context.AdmGroupMenus
            .Where(x => x.GroupId == groupId)
            .Select(x => x.MenuId)
            .ToListAsync()).ToHashSet();

        foreach (var menuId in request.MenuIds.Distinct())
        {
            if (!existingGroupMenuIds.Contains(menuId))
                _context.AdmGroupMenus.Add(new AdmGroupMenu { GroupId = groupId, MenuId = menuId });
        }

        await _context.SaveChangesAsync(default);
        return Ok(new { message = "Permissions saved.", count = request.MenuIds.Distinct().Count() });
    }
}

public class SavePermissionsRequest
{
    public string CompCode { get; set; } = string.Empty;
    public string UserId { get; set; } = string.Empty;
    public List<string> MenuIds { get; set; } = new();
}
