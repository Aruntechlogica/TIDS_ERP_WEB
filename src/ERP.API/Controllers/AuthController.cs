using System;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ERP.Application.Common.Interfaces;

namespace ERP.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly IAuthService _authService;

    public AuthController(IAuthService authService)
    {
        _authService = authService;
    }

    public class AdmLoginRequest
    {
        public string UserId { get; set; } = string.Empty;
        public string Password { get; set; } = string.Empty;
    }

    [AllowAnonymous]
    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] AdmLoginRequest request, CancellationToken cancellationToken)
    {
        try
        {
            var token = await _authService.LoginAsync(request.UserId, request.Password, cancellationToken);
            return Ok(new { Token = token });
        }
        catch (UnauthorizedAccessException ex)
        {
            return Unauthorized(new { Message = ex.Message });
        }
    }

    public class GeneratePasswordRequest
    {
        public string PlainTextPassword { get; set; } = string.Empty;
    }

    [AllowAnonymous]
    [HttpPost("generate-password")]
    public IActionResult GeneratePassword([FromBody] GeneratePasswordRequest request)
    {
        // This is a developer utility to generate BCrypt hashes for the USER_PWD_WEB column.
        var hash = _authService.GeneratePasswordHash(request.PlainTextPassword);
        return Ok(new { PlainText = request.PlainTextPassword, Hash = hash });
    }
}
