using System;
using System.Threading;
using System.Threading.Tasks;
using MediatR;
using FluentValidation;
using ERP.SharedKernel;
using ERP.Domain.Entities;
using ERP.Application.Common.Interfaces;

namespace ERP.Application.Companies.Commands.CreateCompany;

public record CreateCompanyCommand(
    string Name,
    string RegistrationNumber,
    string TaxId,
    string Address,
    string Phone,
    string Email,
    string Currency) : IRequest<Result<Guid>>;

public class CreateCompanyCommandHandler : IRequestHandler<CreateCompanyCommand, Result<Guid>>
{
    private readonly IApplicationDbContext _context;

    public CreateCompanyCommandHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<Result<Guid>> Handle(CreateCompanyCommand request, CancellationToken cancellationToken)
    {
        var company = Company.Create(
            request.Name,
            request.RegistrationNumber,
            request.TaxId,
            request.Address,
            request.Phone,
            request.Email,
            request.Currency);

        _context.Companies.Add(company);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(company.Id);
    }
}

public class CreateCompanyCommandValidator : AbstractValidator<CreateCompanyCommand>
{
    public CreateCompanyCommandValidator()
    {
        RuleFor(v => v.Name).NotEmpty().MaximumLength(200);
        RuleFor(v => v.RegistrationNumber).NotEmpty().MaximumLength(100);
        RuleFor(v => v.TaxId).NotEmpty().MaximumLength(100);
        RuleFor(v => v.Address).MaximumLength(500);
        RuleFor(v => v.Phone).MaximumLength(50);
        RuleFor(v => v.Email).EmailAddress().MaximumLength(100);
        RuleFor(v => v.Currency).NotEmpty().MaximumLength(10);
    }
}
