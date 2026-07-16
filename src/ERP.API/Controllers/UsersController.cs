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

[Authorize(Policy = "SuperAdmin")]
[ApiController]
[Route("api/[controller]")]
public class UsersController : ControllerBase
{
    private readonly IApplicationDbContext _context;
    private readonly IAuthService _auth;
    private readonly ICurrentUserService _currentUser;

    public UsersController(IApplicationDbContext context, IAuthService auth, ICurrentUserService currentUser)
    {
        _context = context;
        _auth = auth;
        _currentUser = currentUser;
    }

    // ── User groups (ADM_GROUP) ─────────────────────────────────
    [HttpGet("groups")]
    public async Task<IActionResult> GetGroups()
    {
        var groups = await _context.AdmGroups
            .OrderBy(g => g.GroupName)
            .Select(g => new { id = g.GroupId, name = g.GroupName })
            .ToListAsync();
        return Ok(groups);
    }

    // ── Users within a group ────────────────────────────────────
    [HttpGet("groups/{groupId}/users")]
    public async Task<IActionResult> GetUsersByGroup(string groupId)
    {
        // Oracle has no boolean type — materialise first, then map the "Y"/"N" flags in memory.
        var rows = await _context.AdmUsers
            .Where(u => u.UserGroupId == groupId)
            .OrderBy(u => u.UserDesc)
            .Select(u => new { u.UserId, u.UserDesc, u.UserEmailId, u.UserGroupId, u.UserFrzFlag, u.UserIsSuperAdmin })
            .ToListAsync();

        var users = rows.Select(u => new
        {
            userId = u.UserId,
            userDesc = u.UserDesc,
            emailId = u.UserEmailId,
            groupId = u.UserGroupId,
            frozen = u.UserFrzFlag == "Y",
            isSuperAdmin = u.UserIsSuperAdmin == "Y",
        });
        return Ok(users);
    }

    // ── Companies master (for assignment) ───────────────────────
    [HttpGet("companies")]
    public async Task<IActionResult> GetCompanies()
    {
        var companies = await _context.FmCompanies
            .OrderBy(c => c.CompName)
            .Select(c => new { code = c.CompCode, name = c.CompName })
            .ToListAsync();
        return Ok(companies);
    }

    // ── Divisions for a company (FM_DIVISION) ───────────────────
    [HttpGet("companies/{compCode}/divisions")]
    public async Task<IActionResult> GetDivisions(string compCode)
    {
        var divisions = await _context.FmDivisions
            .Where(d => d.CompCode == compCode && d.FrzFlag != "Y")
            .OrderBy(d => d.DivnName)
            .Select(d => new { code = d.DivnCode, name = d.DivnName })
            .ToListAsync();
        return Ok(divisions);
    }

    // ── Location master (OM_LOCATION) ───────────────────────────
    [HttpGet("locations")]
    public async Task<IActionResult> GetLocations()
    {
        var locations = await _context.OmLocations
            .Where(l => l.FrzFlag != "Y")
            .OrderBy(l => l.LocnName)
            .Select(l => new { code = l.LocnCode, name = l.LocnName, compCode = l.CompCode })
            .ToListAsync();
        return Ok(locations);
    }

    // ── Full user detail: details + companies + locations ───────
    [HttpGet("{userId}")]
    public async Task<IActionResult> GetUser(string userId)
    {
        var u = await _context.AdmUsers.FirstOrDefaultAsync(x => x.UserId == userId);
        if (u == null) return NotFound();

        var companies = await _context.AdmUserComps.Where(x => x.UserId == userId).Select(x => x.CompCode).ToListAsync();
        var locations = await _context.AdmUserLocations.Where(x => x.UserId == userId).Select(x => x.LocnCode).ToListAsync();
        var divisions = await _context.AdmUserCompDivisions.Where(x => x.UserId == userId)
            .Select(x => new { compCode = x.CompCode, divnCode = x.DivnCode }).ToListAsync();

        return Ok(new
        {
            userId = u.UserId,
            userDesc = u.UserDesc,
            groupId = u.UserGroupId,
            emailId = u.UserEmailId,
            telNo = u.UserTelNo,
            telExtn = u.UserTelExtn,
            faxNo = u.UserFaxNo,
            empCode = u.UserEmpCode,
            sessions = u.UserSession,
            rptSessions = u.UserRptSession,
            frozen = u.UserFrzFlag == "Y",
            forceChangePwd = u.UserChangePwdFlag == "Y",
            allowChangePwd = u.UserAskPasswdFlag == "Y",
            isSuperAdmin = u.UserIsSuperAdmin == "Y",
            companies,
            locations,
            divisions,
        });
    }

    // ── Create user ─────────────────────────────────────────────
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] SaveUserRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.UserId)) return BadRequest("User ID is required.");
        // Avoid AnyAsync — the Oracle provider renders its boolean result as a bare
        // FALSE literal (ORA-00904). Null-check a fetched id instead.
        var dupId = await _context.AdmUsers
            .Where(x => x.UserId == req.UserId)
            .Select(x => x.UserId)
            .FirstOrDefaultAsync();
        if (dupId != null)
            return Conflict("A user with this ID already exists.");
        if (string.IsNullOrEmpty(req.Password)) return BadRequest("Password is required.");

        var uid = _currentUser.UserId ?? "SYSTEM";
        var now = DateTime.Now;

        var user = new AdmUser
        {
            UserId = req.UserId,
            UserDesc = req.UserDesc,
            UserGroupId = req.GroupId,
            UserEmailId = req.EmailId,
            UserTelNo = req.TelNo,
            UserTelExtn = req.TelExtn,
            UserFaxNo = req.FaxNo,
            UserEmpCode = req.EmpCode,
            UserSession = req.Sessions ?? 0,
            UserRptSession = req.RptSessions ?? 0,
            UserPwd = req.Password,                              // legacy plain column (NOT NULL)
            UserPwdWeb = _auth.GeneratePasswordHash(req.Password), // web bcrypt hash
            UserFrzFlag = req.Frozen ? "Y" : "N",
            UserChangePwdFlag = req.ForceChangePwd ? "Y" : "N",
            UserAskPasswdFlag = req.AllowChangePwd ? "Y" : "N",
            UserIsSuperAdmin = req.IsSuperAdmin ? "Y" : "N",
            UserCrUid = uid,
            UserCrDt = now,
        };
        _context.AdmUsers.Add(user);

        SyncCompanies(req.UserId, req.Companies, uid, now);
        SyncDivisions(req.UserId, req.Divisions, uid, now);
        SyncLocations(req.UserId, req.Locations, uid, now);

        await _context.SaveChangesAsync(default);
        return Ok(new { message = "User created.", userId = req.UserId });
    }

    // ── Update user ─────────────────────────────────────────────
    [HttpPut("{userId}")]
    public async Task<IActionResult> Update(string userId, [FromBody] SaveUserRequest req)
    {
        var user = await _context.AdmUsers.FirstOrDefaultAsync(x => x.UserId == userId);
        if (user == null) return NotFound();

        var uid = _currentUser.UserId ?? "SYSTEM";
        var now = DateTime.Now;

        user.UserDesc = req.UserDesc;
        user.UserGroupId = req.GroupId;
        user.UserEmailId = req.EmailId;
        user.UserTelNo = req.TelNo;
        user.UserTelExtn = req.TelExtn;
        user.UserFaxNo = req.FaxNo;
        user.UserEmpCode = req.EmpCode;
        user.UserSession = req.Sessions ?? user.UserSession;
        user.UserRptSession = req.RptSessions ?? user.UserRptSession;
        user.UserFrzFlag = req.Frozen ? "Y" : "N";
        user.UserChangePwdFlag = req.ForceChangePwd ? "Y" : "N";
        user.UserAskPasswdFlag = req.AllowChangePwd ? "Y" : "N";
        user.UserIsSuperAdmin = req.IsSuperAdmin ? "Y" : "N";
        user.UserUpdUid = uid;
        user.UserUpdDt = now;

        if (!string.IsNullOrEmpty(req.Password))
        {
            user.UserPwd = req.Password;
            user.UserPwdWeb = _auth.GeneratePasswordHash(req.Password);
            user.UserLastPwdChgDt = now;
        }

        // Replace company + location assignments.
        var existingComps = await _context.AdmUserComps.Where(x => x.UserId == userId).ToListAsync();
        _context.AdmUserComps.RemoveRange(existingComps);
        SyncCompanies(userId, req.Companies, uid, now);

        var existingDivs = await _context.AdmUserCompDivisions.Where(x => x.UserId == userId).ToListAsync();
        _context.AdmUserCompDivisions.RemoveRange(existingDivs);
        SyncDivisions(userId, req.Divisions, uid, now);

        var existingLocs = await _context.AdmUserLocations.Where(x => x.UserId == userId).ToListAsync();
        _context.AdmUserLocations.RemoveRange(existingLocs);
        SyncLocations(userId, req.Locations, uid, now);

        await _context.SaveChangesAsync(default);
        return Ok(new { message = "User updated.", userId });
    }

    private void SyncCompanies(string userId, List<string> comps, string uid, DateTime now)
    {
        foreach (var code in (comps ?? new()).Distinct())
            _context.AdmUserComps.Add(new AdmUserComp { UserId = userId, CompCode = code, CrUid = uid, CrDt = now });
    }

    private void SyncDivisions(string userId, List<DivisionDto> divs, string uid, DateTime now)
    {
        foreach (var d in (divs ?? new())
                 .Where(x => !string.IsNullOrWhiteSpace(x.CompCode) && !string.IsNullOrWhiteSpace(x.DivnCode))
                 .GroupBy(x => (x.CompCode, x.DivnCode)).Select(g => g.First()))
        {
            _context.AdmUserCompDivisions.Add(new AdmUserCompDivision
            {
                UserId = userId, CompCode = d.CompCode, DivnCode = d.DivnCode,
                FrzFlag = "N", CrUid = uid, CrDt = now,
            });
        }
    }

    private void SyncLocations(string userId, List<string> locns, string uid, DateTime now)
    {
        foreach (var code in (locns ?? new()).Distinct())
            _context.AdmUserLocations.Add(new AdmUserLocation
            {
                UserId = userId, LocnCode = code, FrzFlag = "N", CrUid = uid, CrDt = now,
            });
    }
}

public class SaveUserRequest
{
    public string UserId { get; set; } = string.Empty;
    public string UserDesc { get; set; } = string.Empty;
    public string GroupId { get; set; } = string.Empty;
    public string? Password { get; set; }
    public string? EmailId { get; set; }
    public string? TelNo { get; set; }
    public string? TelExtn { get; set; }
    public string? FaxNo { get; set; }
    public string? EmpCode { get; set; }
    public int? Sessions { get; set; }
    public int? RptSessions { get; set; }
    public bool Frozen { get; set; }
    public bool ForceChangePwd { get; set; }
    public bool AllowChangePwd { get; set; }
    public bool IsSuperAdmin { get; set; }
    public List<string> Companies { get; set; } = new();
    public List<DivisionDto> Divisions { get; set; } = new();
    public List<string> Locations { get; set; } = new();
}

public class DivisionDto
{
    public string CompCode { get; set; } = string.Empty;
    public string DivnCode { get; set; } = string.Empty;
}
