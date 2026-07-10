using System;

namespace ERP.Contracts;

public record CreateCompanyRequest(
    string Name,
    string RegistrationNumber,
    string TaxId,
    string Address,
    string Phone,
    string Email,
    string Currency);

public record UpdateCompanyRequest(
    string Name,
    string RegistrationNumber,
    string TaxId,
    string Address,
    string Phone,
    string Email,
    string Currency);

public record CompanyDto(
    Guid Id,
    string Name,
    string RegistrationNumber,
    string TaxId,
    string Address,
    string Phone,
    string Email,
    string Currency,
    bool IsActive);
