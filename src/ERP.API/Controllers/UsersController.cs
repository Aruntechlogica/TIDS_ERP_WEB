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

    // ── Create a user group ─────────────────────────────────────
    [HttpPost("groups")]
    public async Task<IActionResult> CreateGroup([FromBody] GroupDto dto)
    {
        var error = ValidateGroup(dto, isNew: true);
        if (error != null) return BadRequest(error);

        var id = dto.Id.Trim().ToUpperInvariant();

        // Avoid AnyAsync — Oracle renders its boolean result as a bare FALSE
        // literal (ORA-00904). Null-check a fetched id instead.
        var existing = await _context.AdmGroups
            .Where(g => g.GroupId == id).Select(g => g.GroupId).FirstOrDefaultAsync();
        if (existing != null) return Conflict($"A group with ID '{id}' already exists.");

        _context.AdmGroups.Add(new AdmGroup { GroupId = id, GroupName = dto.Name.Trim() });
        await _context.SaveChangesAsync(default);
        return Ok(new { id, name = dto.Name.Trim() });
    }

    // ── Rename a user group. The GROUP_ID is the key and never changes. ──
    [HttpPut("groups/{groupId}")]
    public async Task<IActionResult> UpdateGroup(string groupId, [FromBody] GroupDto dto)
    {
        var error = ValidateGroup(dto, isNew: false);
        if (error != null) return BadRequest(error);

        var group = await _context.AdmGroups.FirstOrDefaultAsync(g => g.GroupId == groupId);
        if (group is null) return NotFound();

        group.GroupName = dto.Name.Trim();
        await _context.SaveChangesAsync(default);
        return Ok(new { id = group.GroupId, name = group.GroupName });
    }

    private static string? ValidateGroup(GroupDto dto, bool isNew)
    {
        if (isNew && string.IsNullOrWhiteSpace(dto.Id)) return "Group ID is required.";
        if (isNew && dto.Id.Trim().Length > 5) return "Group ID cannot exceed 5 characters.";
        if (string.IsNullOrWhiteSpace(dto.Name)) return "Group name is required.";
        if (dto.Name.Trim().Length > 30) return "Group name cannot exceed 30 characters.";
        return null;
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

    /// <summary>
    /// Mirrors the ADM_USER constraints so callers get a clear message instead
    /// of a raw ORA-01400 (NOT NULL) or ORA-12899 (value too large).
    /// </summary>
    private static string? Validate(SaveUserRequest req, bool isNew)
    {
        if (isNew)
        {
            if (string.IsNullOrWhiteSpace(req.UserId)) return "User ID is required.";
            if (req.UserId.Trim().Length > 10) return "User ID cannot exceed 10 characters.";
        }

        // USER_DESC VARCHAR2(30) NOT NULL
        if (string.IsNullOrWhiteSpace(req.UserDesc)) return "User name is required.";
        if (req.UserDesc.Trim().Length > 30) return "User name cannot exceed 30 characters.";

        // USER_GROUP_ID VARCHAR2(5) NOT NULL
        if (string.IsNullOrWhiteSpace(req.GroupId)) return "User group is required.";
        if (req.GroupId.Trim().Length > 5) return "User group is invalid.";

        // USER_PWD VARCHAR2(50) NOT NULL — the legacy column stores it as typed.
        if (isNew && string.IsNullOrEmpty(req.Password)) return "Password is required.";
        if (!string.IsNullOrEmpty(req.Password) && req.Password.Length > 50)
            return "Password cannot exceed 50 characters.";

        if (req.EmailId?.Length > 50) return "Email cannot exceed 50 characters.";
        if (req.TelNo?.Length > 15) return "Phone cannot exceed 15 characters.";
        if (req.TelExtn?.Length > 5) return "Extension cannot exceed 5 characters.";
        if (req.FaxNo?.Length > 15) return "Fax cannot exceed 15 characters.";
        if (req.EmpCode?.Length > 6) return "Employee code cannot exceed 6 characters.";
        if (req.Sessions is < 0) return "No. of sessions cannot be negative.";
        if (req.RptSessions is < 0) return "Report sessions cannot be negative.";

        return null;
    }

    // ── Create user ─────────────────────────────────────────────
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] SaveUserRequest req)
    {
        var invalid = Validate(req, isNew: true);
        if (invalid != null) return BadRequest(invalid);

        // Avoid AnyAsync — the Oracle provider renders its boolean result as a bare
        // FALSE literal (ORA-00904). Null-check a fetched id instead.
        var dupId = await _context.AdmUsers
            .Where(x => x.UserId == req.UserId)
            .Select(x => x.UserId)
            .FirstOrDefaultAsync();
        if (dupId != null)
            return Conflict("A user with this ID already exists.");

        var groupOk = await _context.AdmGroups
            .Where(g => g.GroupId == req.GroupId).Select(g => g.GroupId).FirstOrDefaultAsync();
        if (groupOk == null) return BadRequest($"User group '{req.GroupId}' does not exist.");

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
            UserTidsPwd = _auth.GeneratePasswordHash(req.Password), // web bcrypt hash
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
        // Password is optional on update (blank = keep existing).
        var invalid = Validate(req, isNew: false);
        if (invalid != null) return BadRequest(invalid);

        var user = await _context.AdmUsers.FirstOrDefaultAsync(x => x.UserId == userId);
        if (user == null) return NotFound();

        var groupOk = await _context.AdmGroups
            .Where(g => g.GroupId == req.GroupId).Select(g => g.GroupId).FirstOrDefaultAsync();
        if (groupOk == null) return BadRequest($"User group '{req.GroupId}' does not exist.");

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
            user.UserTidsPwd = _auth.GeneratePasswordHash(req.Password);
            user.UserLastPwdChgDt = now;
            user.UserPwdWeb = null;   // retire the old hash once the new one is set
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

/// <summary>A user group (ADM_GROUP). Id is the key and is set only on create.</summary>
public class GroupDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
}
