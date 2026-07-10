using System;
using Microsoft.AspNetCore.Mvc;
using MediatR;
using ERP.SharedKernel;

namespace ERP.API.Controllers;

/// <summary>
/// Abstract base controller to centralize Mediator access and map business Results to HTTP status codes.
/// </summary>
[ApiController]
[Route("api/[controller]")]
public abstract class ApiControllerBase : ControllerBase
{
    private ISender? _mediator;
    
    // Resolve Mediator dynamically per request from dependency injection
    protected ISender Mediator => _mediator ??= HttpContext.RequestServices.GetRequiredService<ISender>();

    /// <summary>
    /// Maps a void Result pattern response to HTTP statuses.
    /// </summary>
    protected ActionResult MapResult(Result result)
    {
        if (result.IsSuccess)
        {
            return Ok();
        }

        return MapFailure(result.Error);
    }

    /// <summary>
    /// Maps a value-typed Result response to HTTP statuses.
    /// </summary>
    protected ActionResult MapResult<T>(Result<T> result)
    {
        if (result.IsSuccess)
        {
            return Ok(result.Value);
        }

        return MapFailure(result.Error);
    }

    private ActionResult MapFailure(Error error)
    {
        // Route common domain error patterns to correct HTTP status codes
        if (error.Code.Contains("NotFound", StringComparison.OrdinalIgnoreCase))
        {
            return NotFound(new { error.Code, error.Message });
        }

        if (error.Code.Contains("Unauthorized", StringComparison.OrdinalIgnoreCase) || 
            error.Code.Contains("InvalidCredentials", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error.Code, error.Message });
        }

        return BadRequest(new { error.Code, error.Message });
    }
}
