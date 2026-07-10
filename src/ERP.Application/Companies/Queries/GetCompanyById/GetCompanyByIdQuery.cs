using System;
using System.Threading;
using System.Threading.Tasks;
using MediatR;
using Microsoft.EntityFrameworkCore;
using ERP.SharedKernel;
using ERP.Contracts;
using ERP.Application.Common.Interfaces;

namespace ERP.Application.Companies.Queries.GetCompanyById;

public record GetCompanyByIdQuery(Guid Id) : IRequest<Result<CompanyDto>>;

public class GetCompanyByIdQueryHandler : IRequestHandler<GetCompanyByIdQuery, Result<CompanyDto>>
{
    private readonly IApplicationDbContext _context;

    public GetCompanyByIdQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<Result<CompanyDto>> Handle(GetCompanyByIdQuery request, CancellationToken cancellationToken)
    {
        var company = await _context.Companies
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == request.Id, cancellationToken);

        if (company == null)
        {
            return Result.Failure<CompanyDto>(new Error("Company.NotFound", $"Company with ID {request.Id} was not found."));
        }

        var dto = new CompanyDto(
            company.Id,
            company.Name,
            company.RegistrationNumber,
            company.TaxId,
            company.Address,
            company.Phone,
            company.Email,
            company.Currency,
            company.IsActive);

        return Result.Success(dto);
    }
}
