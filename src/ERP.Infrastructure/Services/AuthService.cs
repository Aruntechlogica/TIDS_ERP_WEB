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

    public async Task<string> LoginAsync(string userId, string password, CancellationToken cancellationToken)
    {
        // Support SuperAdmin logic explicitly
        var user = await _context.AdmUsers
            .FirstOrDefaultAsync(u => u.UserId == userId, cancellationToken);

        if (user == null)
            throw new UnauthorizedAccessException("Invalid user ID or password.");

        if (user.UserFrzFlag == "Y")
            throw new UnauthorizedAccessException("Account is frozen.");

        // For legacy plain text or newly hashed passwords
        // Ideally all are hashed. If it's a test environment or you want a backdoor plain text check for transition:
        // if (user.UserPwdWeb != password && !BCrypt.Net.BCrypt.Verify(password, user.UserPwdWeb))
        
        // BCrypt Verification
        bool isPasswordValid = false;
        try
        {
            isPasswordValid = BCrypt.Net.BCrypt.Verify(password, user.UserPwdWeb);
        }
        catch (Exception)
        {
            // If the hash is not a valid BCrypt string, it throws. 
            // Fallback to strict plain text check for legacy transition (Optional)
            if (user.UserPwdWeb == password)
            {
                isPasswordValid = true;
            }
        }

        if (!isPasswordValid)
            throw new UnauthorizedAccessException("Invalid user ID or password.");

        return GenerateJwtToken(user);
    }

    public string GeneratePasswordHash(string password)
    {
        // Generate BCrypt hash
        return BCrypt.Net.BCrypt.HashPassword(password);
    }

    private string GenerateJwtToken(AdmUser user)
    {
        var secret = _configuration["JwtSettings:Secret"]!;
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, user.UserId),
            new Claim(ClaimTypes.NameIdentifier, user.UserId),
            new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
            new Claim("IsSuperAdmin", user.UserIsSuperAdmin == "Y" ? "true" : "false"),
            new Claim("GroupId", user.UserGroupId ?? string.Empty)
        };

        var token = new JwtSecurityToken(
            issuer: _configuration["JwtSettings:Issuer"],
            audience: _configuration["JwtSettings:Audience"],
            claims: claims,
            expires: DateTime.UtcNow.AddHours(8),
            signingCredentials: creds
        );

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
