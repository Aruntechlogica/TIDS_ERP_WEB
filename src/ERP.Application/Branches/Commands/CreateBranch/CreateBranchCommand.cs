using System;
using System.Threading;
using System.Threading.Tasks;
using MediatR;
using FluentValidation;
using ERP.SharedKernel;
using ERP.Domain.Entities;
using ERP.Application.Common.Interfaces;

namespace ERP.Application.Branches.Commands.CreateBranch;

public record CreateBranchCommand(
    string Name,
    string Code,
    string Address,
    string Phone,
    string Email,
    Guid? CompanyId = null) : IRequest<Result<Guid>>;

public class CreateBranchCommandHandler : IRequestHandler<CreateBranchCommand, Result<Guid>>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;

    public CreateBranchCommandHandler(IApplicationDbContext context, ICurrentUserService currentUserService)
    {
        _context = context;
        _currentUserService = currentUserService;
    }

    public async Task<Result<Guid>> Handle(CreateBranchCommand request, CancellationToken cancellationToken)
    {
        var targetCompanyId = request.CompanyId ?? _currentUserService.CompanyId;

        if (targetCompanyId == null || targetCompanyId == Guid.Empty)
        {
            return Result.Failure<Guid>(new Error("Branch.InvalidCompany", "Company context must be established before creating a branch."));
        }

        var branch = Branch.Create(
            targetCompanyId.Value,
            request.Name,
            request.Code,
            request.Address,
            request.Phone,
            request.Email);

        _context.Branches.Add(branch);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(branch.Id);
    }
}

public class CreateBranchCommandValidator : AbstractValidator<CreateBranchCommand>
{
    public CreateBranchCommandValidator()
    {
        RuleFor(v => v.Name).NotEmpty().MaximumLength(200);
        RuleFor(v => v.Code).NotEmpty().MaximumLength(50);
        RuleFor(v => v.Address).MaximumLength(500);
        RuleFor(v => v.Phone).MaximumLength(50);
        RuleFor(v => v.Email).EmailAddress().MaximumLength(100);
    }
}
