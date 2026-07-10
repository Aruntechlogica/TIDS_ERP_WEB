using System;

namespace ERP.SharedKernel;

/// <summary>
/// Interface to enforce tenant (Company/Branch) isolation on entities.
/// </summary>
public interface IMultiTenant
{
    Guid CompanyId { get; }
    Guid? BranchId { get; }
}

/// <summary>
/// Base class for auditable entities that require tracking who and when records were created, updated, or soft-deleted, as well as optimistic concurrency token.
/// </summary>
public abstract class AuditableEntity<TId> : Entity<TId> where TId : notnull
{
    public string CreatedBy { get; set; } = string.Empty;
    public DateTime CreatedDate { get; set; } = DateTime.UtcNow;
    
    public string? UpdatedBy { get; set; }
    public DateTime? UpdatedDate { get; set; }
    
    public string? DeletedBy { get; set; }
    public DateTime? DeletedDate { get; set; }
    
    public bool IsDeleted { get; set; } = false;
    
    // Concurrency token for optimistic concurrency checks in EF Core.
    // GUID works consistently across database providers (including Oracle).
    public Guid RowVersion { get; set; } = Guid.NewGuid();

    protected AuditableEntity(TId id) : base(id) { }
    
    protected AuditableEntity() : base() { }
}
