using System;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;
using ERP.Application.Common.Interfaces;
using ERP.Domain.Entities;

namespace ERP.Infrastructure.Services;

public class AuthService : IAuthService
{
    private readonly IApplicationDbContext _context;
    private readonly IConfiguration _configuration;

    public AuthService(IApplicationDbContext context, IConfiguration configuration)
    {
        _context = context;
        _configuration = configuration;
    }

    public async Task<string> LoginAsync(string userId, string password, bool remember, CancellationToken cancellationToken)
    {
        // Support SuperAdmin logic explicitly
        var user = await _context.AdmUsers
            .FirstOrDefaultAsync(u => u.UserId == userId, cancellationToken);

        if (user == null)
            throw new UnauthorizedAccessException("Invalid user ID or password.");

        if (user.UserFrzFlag == "Y")
            throw new UnauthorizedAccessException("Account is frozen.");

        // The web password hash lives in USER_TIDS_PWD. Users created before the
        // move still have theirs in USER_PWD_WEB, so fall back to it — otherwise
        // every existing user would be locked out.
        var storedHash = !string.IsNullOrWhiteSpace(user.UserTidsPwd)
            ? user.UserTidsPwd
            : user.UserPwdWeb;

        bool isPasswordValid = false;
        try
        {
            isPasswordValid = BCrypt.Net.BCrypt.Verify(password, storedHash);
        }
        catch (Exception)
        {
            // Not a valid BCrypt string — fall back to a strict plain-text
            // comparison for un-migrated legacy rows.
            if (storedHash == password)
            {
                isPasswordValid = true;
            }
        }

        if (!isPasswordValid)
            throw new UnauthorizedAccessException("Invalid user ID or password.");

        return GenerateJwtToken(user, remember: remember);
    }

    public string GeneratePasswordHash(string password)
    {
        // Generate BCrypt hash
        return BCrypt.Net.BCrypt.HashPassword(password);
    }

    /// <summary>
    /// Issues a token for an already-verified user (WebAuthn / Windows Hello).
    /// No password is checked here — the caller must have validated the
    /// authenticator's signature first.
    /// </summary>
    public async Task<string> LoginWithoutPasswordAsync(string userId, CancellationToken cancellationToken)
    {
        var user = await _context.AdmUsers.FirstOrDefaultAsync(u => u.UserId == userId, cancellationToken)
            ?? throw new UnauthorizedAccessException("User not found.");

        if (user.UserFrzFlag == "Y")
            throw new UnauthorizedAccessException("Account is frozen.");

        return GenerateJwtToken(user);
    }

    /// <summary>
    /// Re-issues the token scoped to a company, after verifying the user really
    /// belongs to it. The company therefore lives in a signed claim and cannot
    /// be tampered with client-side.
    /// </summary>
    public async Task<string> SelectCompanyAsync(string userId, string compCode, bool remember, CancellationToken cancellationToken)
    {
        var user = await _context.AdmUsers.FirstOrDefaultAsync(u => u.UserId == userId, cancellationToken)
            ?? throw new UnauthorizedAccessException("User not found.");

        if (user.UserFrzFlag == "Y")
            throw new UnauthorizedAccessException("Account is frozen.");

        // Verify membership — avoid AnyAsync (Oracle renders its bool as a bare
        // FALSE literal → ORA-00904); null-check a fetched value instead.
        var member = await _context.AdmUserComps
            .Where(uc => uc.UserId == userId && uc.CompCode == compCode)
            .Select(uc => uc.CompCode)
            .FirstOrDefaultAsync(cancellationToken);

        if (member == null)
            throw new UnauthorizedAccessException("You do not have access to this company.");

        var company = await _context.FmCompanies
            .FirstOrDefaultAsync(c => c.CompCode == compCode, cancellationToken)
            ?? throw new UnauthorizedAccessException("Company not found.");

        return GenerateJwtToken(user, company.CompCode, company.ClientId, remember);
    }

    // remember → a longer-lived token so "Remember me" keeps the user signed in
    // across days (JwtSettings:RememberMeDays, default 30); otherwise the normal
    // 8-hour working-session token. The choice is carried in the "rmb" claim so a
    // company switch (which re-issues the token) preserves the same lifetime.
    private string GenerateJwtToken(AdmUser user, string? compCode = null, string? clientId = null, bool remember = false)
    {
        var secret = _configuration["JwtSettings:Secret"]!;
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new List<Claim>
        {
            new Claim(JwtRegisteredClaimNames.Sub, user.UserId),
            new Claim(ClaimTypes.NameIdentifier, user.UserId),
            new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
            new Claim("IsSuperAdmin", user.UserIsSuperAdmin == "Y" ? "true" : "false"),
            new Claim("GroupId", user.UserGroupId ?? string.Empty)
        };

        // Active company — signed into the token, so it can't be tampered with.
        // Drives menu filtering (ADM_GROUP_MENU_COMP) and the DB tenancy context.
        if (!string.IsNullOrEmpty(compCode)) claims.Add(new Claim("CompCode", compCode));
        if (!string.IsNullOrEmpty(clientId)) claims.Add(new Claim("ClientId", clientId));
        // Remember-me marker, so a company switch re-issues with the same lifetime.
        if (remember) claims.Add(new Claim("rmb", "1"));

        var rememberDays = int.TryParse(_configuration["JwtSettings:RememberMeDays"], out var d) ? d : 30;
        var lifetime = remember ? TimeSpan.FromDays(rememberDays) : TimeSpan.FromHours(8);

        var token = new JwtSecurityToken(
            issuer: _configuration["JwtSettings:Issuer"],
            audience: _configuration["JwtSettings:Audience"],
            claims: claims,
            expires: DateTime.UtcNow.Add(lifetime),
            signingCredentials: creds
        );

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
