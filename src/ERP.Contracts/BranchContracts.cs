using System;

namespace ERP.Contracts;

public record CreateBranchRequest(
    string Name,
    string Code,
    string Address,
    string Phone,
    string Email);

public record UpdateBranchRequest(
    string Name,
    string Code,
    string Address,
    string Phone,
    string Email);

public record BranchDto(
    Guid Id,
    Guid CompanyId,
    string Name,
    string Code,
    string Address,
    string Phone,
    string Email,
    bool IsActive);
