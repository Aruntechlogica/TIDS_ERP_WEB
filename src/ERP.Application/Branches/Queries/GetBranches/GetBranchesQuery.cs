using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using MediatR;
using Microsoft.EntityFrameworkCore;
using ERP.SharedKernel;
using ERP.Contracts;
using ERP.Application.Common.Interfaces;

namespace ERP.Application.Branches.Queries.GetBranches;

public record GetBranchesQuery : IRequest<Result<IReadOnlyList<BranchDto>>>;

public class GetBranchesQueryHandler : IRequestHandler<GetBranchesQuery, Result<IReadOnlyList<BranchDto>>>
{
    private readonly IApplicationDbContext _context;

    public GetBranchesQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<Result<IReadOnlyList<BranchDto>>> Handle(GetBranchesQuery request, CancellationToken cancellationToken)
    {
        var branches = await _context.Branches
            .AsNoTracking()
            .Select(b => new BranchDto(
                b.Id,
                b.CompanyId,
                b.Name,
                b.Code,
                b.Address,
                b.Phone,
                b.Email,
                b.IsActive))
            .ToListAsync(cancellationToken);

        return Result.Success<IReadOnlyList<BranchDto>>(branches);
    }
}
