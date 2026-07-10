using System;
using ERP.SharedKernel;

namespace ERP.Domain.Entities;

/// <summary>
/// Represents a Company Branch in the ERP.
/// </summary>
public class Branch : AuditableEntity<Guid>, IMultiTenant
{
    public string Name { get; private set; }
    public string Code { get; private set; }
    public string Address { get; private set; }
    public string Phone { get; private set; }
    public string Email { get; private set; }
    public bool IsActive { get; private set; }

    // Multi-tenant references
    public Guid CompanyId { get; private set; }
    public virtual Company Company { get; private set; } = null!;

    // For a branch, its branch context is its own ID
    public Guid? BranchId => Id;

    // Constructor for EF Core
    #pragma warning disable CS8618
    private Branch() { }
    #pragma warning restore CS8618

    private Branch(
        Guid id,
        Guid companyId,
        string name,
        string code,
        string address,
        string phone,
        string email) : base(id)
    {
        CompanyId = companyId;
        Name = name;
        Code = code;
        Address = address;
        Phone = phone;
        Email = email;
        IsActive = true;
    }

    public static Branch Create(
        Guid companyId,
        string name,
        string code,
        string address,
        string phone,
        string email)
    {
        if (companyId == Guid.Empty)
            throw new ArgumentException("Company ID must be specified.", nameof(companyId));
            
        return new Branch(
            Guid.NewGuid(),
            companyId,
            name,
            code,
            address,
            phone,
            email);
    }

    public void Update(
        string name,
        string code,
        string address,
        string phone,
        string email)
    {
        Name = name;
        Code = code;
        Address = address;
        Phone = phone;
        Email = email;
    }

    public void Activate() => IsActive = true;
    public void Deactivate() => IsActive = false;
}
