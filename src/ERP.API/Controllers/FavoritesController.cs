using System;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ERP.Application.Common.Interfaces;
using ERP.Domain.Entities;

namespace ERP.API.Controllers;

/// <summary>
/// The logged-in user's pinned (favourite) menus — ADM_USER_FAV_MENU.
/// Each user has their own favourites. Un-pinning sets UF_DELETE_YN = 'Y';
/// rows are never deleted.
/// </summary>
[Authorize]
[ApiController]
[Route("api/[controller]")]
public class FavoritesController : ControllerBase
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUser;

    public FavoritesController(IApplicationDbContext context, ICurrentUserService currentUser)
    {
        _context = context;
        _currentUser = currentUser;
    }

    private static bool IsY(string? flag) =>
        string.Equals(flag?.Trim(), "Y", StringComparison.OrdinalIgnoreCase);

    // ── The user's active favourites, in pin order ──────────────────────
    [HttpGet]
    public async Task<IActionResult> GetFavorites()
    {
        var userId = _currentUser.UserId;
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        var rows = (await _context.AdmUserFavMenus
                .Where(x => x.UserId == userId)
                .ToListAsync())
            .Where(x => !IsY(x.DeleteYn))          // 'N' or NULL = still pinned
            .OrderBy(x => x.SeqNo ?? 0)
            .ToList();

        if (rows.Count == 0) return Ok(Array.Empty<object>());

        // The display name lives in ADM_MENU — don't duplicate it in the fav table.
        var ids = rows.Select(r => r.MenuId).ToList();
        var names = (await _context.AdmMenus
                .Where(m => ids.Contains(m.MenuId))
                .ToListAsync())
            .ToDictionary(m => m.MenuId, m => m.MenuScrName);

        var favs = rows.Select(r => new
        {
            menuId = r.MenuId,
            name = names.TryGetValue(r.MenuId, out var n) ? n : r.MenuId,
            seqNo = r.SeqNo ?? 0,
        });

        return Ok(favs);
    }

    // ── Pin a menu ──────────────────────────────────────────────────────
    [HttpPost]
    public async Task<IActionResult> Pin([FromBody] PinRequest req)
    {
        var userId = _currentUser.UserId;
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        if (string.IsNullOrWhiteSpace(req.MenuId)) return BadRequest("MenuId is required.");

        // Avoid AnyAsync — the Oracle provider renders its boolean result as a bare
        // FALSE literal (ORA-00904). Fetch the id and null-check instead.
        var foundMenuId = await _context.AdmMenus
            .Where(m => m.MenuId == req.MenuId)
            .Select(m => m.MenuId)
            .FirstOrDefaultAsync();
        if (foundMenuId == null) return NotFound("Menu not found.");

        var now = DateTime.Now;
        var rows = await _context.AdmUserFavMenus.Where(x => x.UserId == userId).ToListAsync();
        var nextSeq = rows.Count == 0 ? 1 : rows.Max(x => x.SeqNo ?? 0) + 1;

        var row = rows.FirstOrDefault(x => x.MenuId == req.MenuId);
        if (row == null)
        {
            _context.AdmUserFavMenus.Add(new AdmUserFavMenu
            {
                UserId   = userId,
                MenuId   = req.MenuId,
                SeqNo    = nextSeq,
                DeleteYn = "N",
                CrUid    = userId,
                CrDt     = now,
            });
        }
        else
        {
            // Previously un-pinned: reactivate the existing row, keeping its history.
            row.DeleteYn = "N";
            if (row.SeqNo is null or 0) row.SeqNo = nextSeq;
            row.UpdUid = userId;
            row.UpdDt = now;
        }

        await _context.SaveChangesAsync(default);
        return Ok(new { message = "Pinned." });
    }

    // ── Un-pin — flag only, the row is kept ─────────────────────────────
    [HttpDelete("{menuId}")]
    public async Task<IActionResult> Unpin(string menuId)
    {
        var userId = _currentUser.UserId;
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        var row = await _context.AdmUserFavMenus
            .FirstOrDefaultAsync(x => x.UserId == userId && x.MenuId == menuId);
        if (row == null) return NotFound();

        row.DeleteYn = "Y";            // never Remove() — the row survives
        row.UpdUid = userId;
        row.UpdDt = DateTime.Now;

        await _context.SaveChangesAsync(default);
        return Ok(new { message = "Unpinned." });
    }
}

public class PinRequest
{
    public string MenuId { get; set; } = string.Empty;
    public string? Name { get; set; }   // accepted but not stored — name comes from ADM_MENU
}
