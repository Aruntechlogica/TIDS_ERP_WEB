using System;
using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using ERP.Application.Common.Interfaces;

namespace ERP.Infrastructure.Services;

/// <summary>
/// Service to parse claims from the active HTTP request context.
/// Provides tenant and user credentials to DB contexts and command handlers.
/// </summary>
public class CurrentUserService : ICurrentUserService
{
    private readonly IHttpContextAccessor _httpContextAccessor;

    public CurrentUserService(IHttpContextAccessor httpContextAccessor)
    {
        _httpContextAccessor = httpContextAccessor;
    }

    public string? UserId => _httpContextAccessor.HttpContext?.User?.FindFirstValue(ClaimTypes.NameIdentifier);

    public Guid? CompanyId
    {
        get
        {
            var companyIdClaim = _httpContextAccessor.HttpContext?.User?.FindFirstValue("CompanyId");
            return Guid.TryParse(companyIdClaim, out var companyId) ? companyId : null;
        }
    }

    public Guid? BranchId
    {
        get
        {
            var branchIdClaim = _httpContextAccessor.HttpContext?.User?.FindFirstValue("BranchId");
            return Guid.TryParse(branchIdClaim, out var branchId) ? branchId : null;
        }
    }

    public string? ClientId => _httpContextAccessor.HttpContext?.User?.FindFirstValue("ClientId");

    public string? CompCode => _httpContextAccessor.HttpContext?.User?.FindFirstValue("CompCode");
}
