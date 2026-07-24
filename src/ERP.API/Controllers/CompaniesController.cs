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
    private readonly ISqlQuery _sql;

    public CompaniesController(IApplicationDbContext context, ICurrentUserService currentUser,
                               IAuthService auth, ISqlQuery sql)
    {
        _context = context;
        _currentUser = currentUser;
        _auth = auth;
        _sql = sql;
    }

    // ── Current accounting year for a company ───────────────────────────
    // FM_COMP_ACNT_YEAR holds a row per year flagged previous / current / next;
    // 'C' is the one in progress. Dapper rather than EF — the table has no entity
    // and only this one value is needed.
    [HttpGet("{compCode}/accounting-year")]
    public async Task<IActionResult> AccountingYear(string compCode)
    {
        // TO_CHAR so the value maps cleanly whether the column is NUMBER or VARCHAR2 —
        // Dapper cannot bind an Oracle NUMBER straight to string.
        var year = await _sql.QueryFirstOrDefaultAsync<string>(
            @"SELECT TO_CHAR(CAY_ACNT_YEAR) FROM FM_COMP_ACNT_YEAR
               WHERE CAY_COMP_CODE = :CompCode AND CAY_PREV_CURR_NEXT = 'C'",
            new { CompCode = compCode });

        return Ok(new { compCode, year });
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
            var token = await _auth.SelectCompanyAsync(userId, req.CompCode.Trim(), default);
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
