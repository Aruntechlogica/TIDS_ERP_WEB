using System;

namespace ERP.Application.Common.Interfaces;

/// <summary>
/// Service to retrieve the identity details of the currently authenticated user.
/// </summary>
public interface ICurrentUserService
{
    string? UserId { get; }
    Guid? CompanyId { get; }
    Guid? BranchId { get; }

    // Multi-tenant scope (from signed JWT claims). Drives the DB VPD/RLS session context.
    string? ClientId { get; }
    string? CompCode { get; }
}
