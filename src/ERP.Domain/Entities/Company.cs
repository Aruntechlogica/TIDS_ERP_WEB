using System;
using System.Collections.Generic;
using ERP.SharedKernel;

namespace ERP.Domain.Entities;

/// <summary>
/// Represents a Company (Tenant Root) in the ERP.
/// </summary>
public class Company : AuditableEntity<Guid>
{
    public string Name { get; private set; }
    public string RegistrationNumber { get; private set; }
    public string TaxId { get; private set; }
    public string Address { get; private set; }
    public string Phone { get; private set; }
    public string Email { get; private set; }
    public string Currency { get; private set; }
    public bool IsActive { get; private set; }

    private readonly List<Branch> _branches = new();
    public virtual IReadOnlyCollection<Branch> Branches => _branches.AsReadOnly();

    // Constructor for EF Core
    #pragma warning disable CS8618
    private Company() { }
    #pragma warning restore CS8618

    private Company(
        Guid id,
        string name,
        string registrationNumber,
        string taxId,
        string address,
        string phone,
        string email,
        string currency) : base(id)
    {
        Name = name;
        RegistrationNumber = registrationNumber;
        TaxId = taxId;
        Address = address;
        Phone = phone;
        Email = email;
        Currency = currency;
        IsActive = true;
    }

    public static Company Create(
        string name,
        string registrationNumber,
        string taxId,
        string address,
        string phone,
        string email,
        string currency)
    {
        return new Company(
            Guid.NewGuid(),
            name,
            registrationNumber,
            taxId,
            address,
            phone,
            email,
            currency);
    }

    public void Update(
        string name,
        string registrationNumber,
        string taxId,
        string address,
        string phone,
        string email,
        string currency)
    {
        Name = name;
        RegistrationNumber = registrationNumber;
        TaxId = taxId;
        Address = address;
        Phone = phone;
        Email = email;
        Currency = currency;
    }

    public void Activate() => IsActive = true;
    public void Deactivate() => IsActive = false;

    public void AddBranch(Branch branch)
    {
        _branches.Add(branch);
    }
}
