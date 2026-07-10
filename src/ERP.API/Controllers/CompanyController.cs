using System;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ERP.Contracts;
using ERP.Application.Companies.Commands.CreateCompany;
using ERP.Application.Companies.Queries.GetCompanyById;

namespace ERP.API.Controllers;

/// <summary>
/// Exposes company administration APIs. Secured by JWT validation.
/// </summary>
[Authorize]
public class CompanyController : ApiControllerBase
{
    /// <summary>
    /// Gets a company's details by its ID.
    /// </summary>
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(Guid id)
    {
        var result = await Mediator.Send(new GetCompanyByIdQuery(id));
        return MapResult(result);
    }

    /// <summary>
    /// Creates a new Company profile.
    /// </summary>
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateCompanyRequest request)
    {
        var command = new CreateCompanyCommand(
            request.Name,
            request.RegistrationNumber,
            request.TaxId,
            request.Address,
            request.Phone,
            request.Email,
            request.Currency);

        var result = await Mediator.Send(command);
        return MapResult(result);
    }
}
