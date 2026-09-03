using System;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ERP.Application.Common.Interfaces;

namespace ERP.API.Controllers;

/// <summary>
/// The logged-in user's companies (ADM_USER_COMP × FM_COMPANY) and switching
/// between them. Selecting a company re-issues the JWT with a signed CompCode
/// claim, which then drives company-scoped menu loading.
/// </summary>
[Authorize]
[ApiController]
[Route("api/[controller]")]
public class CompaniesController : ControllerBase
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUser;
    private readonly IAuthService _auth;

    public CompaniesController(IApplicationDbContext context, ICurrentUserService currentUser,
                               IAuthService auth)
    {
        _context = context;
        _currentUser = currentUser;
        _auth = auth;
    }

    // ── Current accounting year for a company ───────────────────────────
    // FM_COMP_ACNT_YEAR holds a row per year flagged previous / current / next;
    // 'C' is the one in progress.
    [HttpGet("{compCode}/accounting-year")]
    public async Task<IActionResult> AccountingYear(string compCode)
    {
        var yr = await _context.FmCompAcntYears
            .Where(x => x.CayCompCode == compCode && x.CayPrevCurrNext == "C")
            .Select(x => (int?)x.CayAcntYear)
            .FirstOrDefaultAsync();

        // Preserve the old string shape (TO_CHAR): null when no current-year row.
        return Ok(new { compCode, year = yr?.ToString() });
    }

    // ── One OM_COMP_PARAMETER value for the given company + PARA_CODE ────
    // Small helper the UI uses to read house-keeping flags (e.g. CPMTH — the
    // current accounting month as 'YYYYMM'). Returns null when the row is
    // missing rather than 404 so the caller can decide the fallback.
    [HttpGet("{compCode}/parameter/{code}")]
    public async Task<IActionResult> Parameter(string compCode, string code)
    {
        var val = await _context.OmCompParameters
            .Where(p => p.ParaCompCode == compCode && p.ParaCode == code)
            .Select(p => p.ParaValue)
            .FirstOrDefaultAsync();
        return Ok(new { compCode, code, value = val });
    }

    private static bool IsY(string? flag) =>
        string.Equals(flag?.Trim(), "Y", StringComparison.OrdinalIgnoreCase);

    // ── Companies this user may work in ─────────────────────────────────
    [HttpGet("mine")]
    public async Task<IActionResult> Mine()
    {
        var userId = _currentUser.UserId;
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        var companies = await (
            from uc in _context.AdmUserComps.Where(x => x.UserId == userId)
            join c in _context.FmCompanies on uc.CompCode equals c.CompCode
            select c
        ).ToListAsync();

        var result = companies
            .Where(c => !IsY(c.CompFrzFlag))                 // hide frozen companies
            .OrderBy(c => c.CompName)
            .Select(c => new
            {
                compCode = c.CompCode,
                name = c.CompName,
                shortName = c.CompShortName,
                nameAr = c.CompNameInAr,
                address = c.CompAdd1,
                vatNo = c.CompVatNo,
                color = c.CompBackgndColor,
                clientId = c.ClientId,
            })
            .ToList();

        return Ok(new { active = _currentUser.CompCode, companies = result });
    }

    // ── Switch company → new token carrying the CompCode claim ──────────
    [HttpPost("select")]
    public async Task<IActionResult> Select([FromBody] SelectCompanyRequest req)
    {
        var userId = _currentUser.UserId;
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        if (string.IsNullOrWhiteSpace(req.CompCode)) return BadRequest("CompCode is required.");

        try
        {
            // Preserve the login's remember-me lifetime across the company switch by
            // reading the marker the current token carries.
            var remember = User.FindFirst("rmb")?.Value == "1";
            var token = await _auth.SelectCompanyAsync(userId, req.CompCode.Trim(), remember, default);
            return Ok(new { token, compCode = req.CompCode.Trim() });
        }
        catch (UnauthorizedAccessException ex)
        {
            return Forbid(ex.Message);
        }
    }
}

public class SelectCompanyRequest
{
    public string CompCode { get; set; } = string.Empty;
}
