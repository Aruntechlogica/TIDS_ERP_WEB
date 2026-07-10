using System;

namespace ERP.Contracts;

public record RegisterRequest(
    string Email,
    string Password,
    string FirstName,
    string LastName,
    string CompanyName,
    string Currency);

public record LoginRequest(
    string Email,
    string Password);

public record AuthResponse(
    string Token,
    string RefreshToken,
    DateTime Expiration,
    UserDto User);

public record UserDto(
    Guid Id,
    string Email,
    string FirstName,
    string LastName,
    string FullName,
    Guid CompanyId,
    Guid? BranchId,
    string Role);

public record RefreshTokenRequest(
    string Token,
    string RefreshToken);
