using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ERP.Application.Common.Interfaces;
using ERP.Domain.Entities;
using System.Security.Claims;

namespace ERP.API.Controllers;

[Authorize]
[ApiController]
[Route("api/[controller]")]
public class MenuController : ControllerBase
{
    private readonly IApplicationDbContext _context;
    private readonly ERP.API.Metadata.MetadataStore _metadata;

    public MenuController(IApplicationDbContext context, ERP.API.Metadata.MetadataStore metadata)
    {
        _context = context;
        _metadata = metadata;
    }

    public class MenuDto
    {
        public string MenuId { get; set; } = string.Empty;
        public string MenuScrName { get; set; } = string.Empty;
        public string? MenuParentId { get; set; }
        public string? MenuAction { get; set; }
        public string? MenuActionType { get; set; }
        public int? MenuLevel { get; set; }
        public int? MenuDispSeqNo { get; set; }
        /// <summary>Lucide icon name for the sidebar; null falls back to the name rules.</summary>
        public string? MenuImage { get; set; }
        /// <summary>Transaction type (e.g. 'INV') — lets the sidebar route Form menus to the right txn screen.</summary>
        public string? MenuTxnType { get; set; }
        /// <summary>Transaction code (e.g. 'ISV') — the specific document type within the txn screen.</summary>
        public string? MenuTxnCode { get; set; }
        public bool IsSuperAdmin { get; set; }
        /// <summary>
        /// The published metadata screen this menu opens (UI_MENU_SCREEN, MS_ACTIVE = 'Y'), or
        /// null to keep the hand-built screen. Its version lets the browser reuse a cached
        /// definition without asking — see docs/METADATA_UI_PLAN.md.
        /// </summary>
        public string? ScrId { get; set; }
        public int? ScrVersion { get; set; }
    }

    /// <summary>
    /// Returns the menus (and sub-menus) visible to the logged-in user.
    /// Mirrors ERPMenu frmMain.vb LoadCacheMenus:
    ///   SELECT ... FROM ADM_MENU
    ///   WHERE MENU_ID IN (
    ///     START WITH the menus assigned to the user's group (ADM_GROUP_MENU),
    ///     CONNECT BY PRIOR MENU_PARENT_ID = MENU_ID   -- walk UP to include ancestors
    ///   ) AND MENU_ACTION_TYPE NOT IN ('N','R')
    ///   ORDER SIBLINGS BY MENU_DISP_SEQ_NO.
    /// SuperAdmin (USER_IS_SUPER_ADMIN = 'Y') sees the whole tree.
    /// </summary>
    [HttpGet("my-menus")]
    public async Task<IActionResult> GetMyMenus()
    {
        // The menu → metadata screen links come from memory; make sure the first load after
        // startup has happened. Best effort: a metadata outage must never break the sidebar
        // (those menus simply keep their hand-built screens).
        try { await _metadata.EnsureLoadedAsync(HttpContext.RequestAborted); }
        catch (Exception) when (!HttpContext.RequestAborted.IsCancellationRequested) { }

        var userId = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                     ?? User.FindFirst(ClaimTypes.Name)?.Value;
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        var user = await _context.AdmUsers.FirstOrDefaultAsync(u => u.UserId == userId);
        if (user == null) return Unauthorized();

        var isSuperAdmin = user.UserIsSuperAdmin == "Y";

        // Pull the full menu tree once (equivalent to the CONNECT BY set in VB) and
        // exclude non-menu / report entries the same way the legacy query does.
        var allMenus = (await _context.AdmMenus.ToListAsync())
            .Where(m => m.MenuActionType != "N" && m.MenuActionType != "R" && m.MenuWebAcess == "Y")
            .ToList();

        // LEVEL is a CONNECT BY pseudocolumn in the legacy query; compute the depth in memory.
        var lookup = allMenus.ToDictionary(m => m.MenuId, m => m);
        foreach (var m in allMenus)
        {
            var level = 1;
            var p = m.MenuParentId;
            while (!string.IsNullOrEmpty(p) && p != "*" && lookup.TryGetValue(p, out var parent))
            {
                level++;
                p = parent.MenuParentId;
                if (level > 20) break; // guard against cyclic data
            }
            m.MenuLevel = level;
        }

        if (isSuperAdmin)
        {
            var everything = Ordered(allMenus).Select(m => ToDto(m, true));
            return Ok(everything);
        }

        // ── Standard user: START WITH the menus assigned to the user's group ──
        // Faithful to frmMain.vb LoadCacheMenus: the effective grant is the
        // company-specific ADM_GROUP_MENU_COMP for the user's group + company.
        // The user's companies come from ADM_USER_COMP (until a company is chosen
        // at login). Fall back to the plain group grant if no company mapping exists.
        var userComps = await _context.AdmUserComps
            .Where(uc => uc.UserId == user.UserId)
            .Select(uc => uc.CompCode)
            .ToListAsync();

        // The active company comes from the signed CompCode claim (set when the
        // user picks a company). Scope the menus to it, but only if the user
        // really belongs to it. With no active company, fall back to all of theirs.
        var activeComp = User.FindFirst("CompCode")?.Value;
        var scopedComps = !string.IsNullOrEmpty(activeComp) && userComps.Contains(activeComp)
            ? new List<string> { activeComp }
            : userComps;

        List<string> assignedIds;
        if (scopedComps.Count > 0)
        {
            assignedIds = await _context.AdmGroupMenuComps
                .Where(gmc => gmc.GroupId == user.UserGroupId && scopedComps.Contains(gmc.CompCode))
                .Select(gmc => gmc.MenuId)
                .Distinct()
                .ToListAsync();
        }
        else
        {
            assignedIds = await _context.AdmGroupMenus
                .Where(gm => gm.GroupId == user.UserGroupId)
                .Select(gm => gm.MenuId)
                .ToListAsync();
        }

        // Walk UP the tree so parent menus are included (CONNECT BY PRIOR MENU_PARENT_ID = MENU_ID).
        var byId = allMenus.ToDictionary(m => m.MenuId, m => m);
        var visible = new HashSet<string>();
        foreach (var id in assignedIds)
        {
            var cursor = id;
            while (!string.IsNullOrEmpty(cursor) && byId.ContainsKey(cursor) && visible.Add(cursor))
            {
                var parent = byId[cursor].MenuParentId;
                if (string.IsNullOrEmpty(parent) || parent == "*") break;
                cursor = parent;
            }
        }

        var menus = Ordered(allMenus.Where(m => visible.Contains(m.MenuId)))
            .Select(m => ToDto(m, false));

        return Ok(menus);
    }

    // ORDER SIBLINGS BY MENU_DISP_SEQ_NO — approximate with level then sequence.
    private static IEnumerable<AdmMenu> Ordered(IEnumerable<AdmMenu> menus) =>
        menus.OrderBy(m => m.MenuLevel ?? 0)
             .ThenBy(m => m.MenuDispSeqNo ?? 0)
             .ThenBy(m => m.MenuScrName);

    private MenuDto ToDto(AdmMenu m, bool isSuperAdmin) => new()
    {
        MenuId = m.MenuId,
        MenuScrName = m.MenuScrName,
        MenuParentId = m.MenuParentId,
        MenuAction = m.MenuAction,
        MenuActionType = m.MenuActionType,
        MenuLevel = m.MenuLevel,
        MenuDispSeqNo = m.MenuDispSeqNo,
        MenuImage = m.MenuImage,
        MenuTxnType = m.MenuTxnType,
        MenuTxnCode = m.MenuTxnCode,
        IsSuperAdmin = isSuperAdmin,
        // Memory-only lookup (MetadataStore) — no extra DB work for the menu load.
        ScrId = _metadata.TryGetByMenu(m.MenuId, out var target) ? target.Screen.Id : null,
        ScrVersion = _metadata.TryGetByMenu(m.MenuId, out var t2) ? t2.Screen.Version : null,
    };
}
