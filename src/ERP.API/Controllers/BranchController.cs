using System;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ERP.Contracts;
using ERP.Application.Branches.Commands.CreateBranch;
using ERP.Application.Branches.Queries.GetBranches;

namespace ERP.API.Controllers;

/// <summary>
/// Exposes branch administration APIs. Secured by JWT validation.
/// </summary>
[Authorize]
public class BranchController : ApiControllerBase
{
    /// <summary>
    /// Gets all branches associated with the authenticated user's company tenant.
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var result = await Mediator.Send(new GetBranchesQuery());
        return MapResult(result);
    }

    /// <summary>
    /// Creates a new Branch profile under the authenticated user's company tenant.
    /// </summary>
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateBranchRequest request)
    {
        var command = new CreateBranchCommand(
            request.Name,
            request.Code,
            request.Address,
            request.Phone,
            request.Email);

        var result = await Mediator.Send(command);
        return MapResult(result);
    }
}
