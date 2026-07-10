using System;

namespace ERP.Application.Common.Interfaces;

/// <summary>
/// Service to generate JWT security tokens and refresh tokens.
/// </summary>
public interface IJwtTokenGenerator
{
    /// <summary>
    /// Generates a signed JWT token containing custom claims.
    /// </summary>
    string GenerateToken(
        string userId, 
        string email, 
        string role, 
        Guid companyId, 
        Guid? branchId, 
        out DateTime expiration);

    /// <summary>
    /// Generates a secure, cryptographically random refresh token.
    /// </summary>
    string GenerateRefreshToken();
}
