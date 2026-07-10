using System;
using Microsoft.AspNetCore.Identity;
using ERP.SharedKernel;

namespace ERP.Identity;

/// <summary>
/// Custom Identity User for the ERP platform.
/// Integrates with ASP.NET Identity while supporting multi-tenant isolation.
/// </summary>
public class ApplicationUser : IdentityUser<Guid>, IMultiTenant
{
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string FullName => $"{FirstName} {LastName}".Trim();
    
    // JWT Refresh Token fields
    public string? RefreshToken { get; set; }
    public DateTime? RefreshTokenExpiryTime { get; set; }
    
    // Multi-tenant configuration
    public Guid CompanyId { get; set; }
    public Guid? BranchId { get; set; }
    
    public bool IsActive { get; set; } = true;
    
    // Custom auditing properties
    public string CreatedBy { get; set; } = string.Empty;
    public DateTime CreatedDate { get; set; } = DateTime.UtcNow;
    
    public string? UpdatedBy { get; set; }
    public DateTime? UpdatedDate { get; set; }
    
    public string? DeletedBy { get; set; }
    public DateTime? DeletedDate { get; set; }
    
    public bool IsDeleted { get; set; } = false;
}
