using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ERP.API.Ai;
using ERP.Application.Common.Interfaces;

namespace ERP.API.Controllers;

/// <summary>
/// "Ask your ERP" — natural-language questions answered from live data by a
/// LOCAL model (LM Studio). Scoped to the caller: user, active company, role.
/// </summary>
[Authorize]
[ApiController]
[Route("api/[controller]")]
public class AssistantController : ControllerBase
{
    private readonly IAiAssistant _ai;
    private readonly ICurrentUserService _currentUser;

    public AssistantController(IAiAssistant ai, ICurrentUserService currentUser)
    {
        _ai = ai;
        _currentUser = currentUser;
    }

    /// <summary>Example questions to show in the UI — only what this user may ask.</summary>
    [HttpGet("suggestions")]
    public IActionResult Suggestions()
    {
        var isSuper = User.HasClaim("IsSuperAdmin", "true");
        var items = _ai.Reports
            .Where(r => !r.SuperAdminOnly || isSuper)
            .Select(r => r.Description);
        return Ok(items);
    }

    [HttpPost("ask")]
    public async Task<IActionResult> Ask([FromBody] AskRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Question)) return BadRequest("Question is required.");

        var ctx = new AskContext(
            _currentUser.UserId ?? "SYSTEM",
            _currentUser.CompCode,
            User.HasClaim("IsSuperAdmin", "true"));

        var result = await _ai.AskAsync(req.Question.Trim(), ctx, ct);
        return Ok(result);
    }
}

public class AskRequest
{
    public string Question { get; set; } = string.Empty;
}
