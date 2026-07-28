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
    private readonly IAiChat _chat;
    private readonly ERP.API.Masters.MasterMcpService _masters;

    public AssistantController(IAiAssistant ai, ICurrentUserService currentUser,
                               IAiChat chat, ERP.API.Masters.MasterMcpService masters)
    {
        _ai = ai;
        _currentUser = currentUser;
        _chat = chat;
        _masters = masters;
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

    /// <summary>
    /// Free-form chat with master lookup and create. A create is only ever PROPOSED
    /// here — the reply carries a plan the user must confirm.
    /// </summary>
    [HttpPost("chat")]
    public async Task<IActionResult> Chat([FromBody] ChatRequest req, CancellationToken ct)
    {
        if (req.Messages is null || req.Messages.Count == 0)
            return BadRequest("At least one message is required.");

        var ctx = new AskContext(
            _currentUser.UserId ?? "SYSTEM",
            _currentUser.CompCode,
            User.HasClaim("IsSuperAdmin", "true"));

        var turns = req.Messages
            .Where(m => !string.IsNullOrWhiteSpace(m.Content))
            .Select(m => new ChatTurn(m.Role ?? "user", m.Content!.Trim()))
            .ToList();

        return Ok(await _chat.ChatAsync(turns, ctx, ct));
    }

    /// <summary>
    /// Commit a create the user confirmed. The row is written by MasterMcpService, so
    /// only registered fields are set and the audit columns come from this JWT.
    /// </summary>
    [HttpPost("chat/confirm")]
    public async Task<IActionResult> ConfirmCreate([FromBody] ConfirmCreateRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Master)) return BadRequest("Master is required.");

        var (ok, result) = await _masters.CreateAsync(req.Master, req.Values ?? new());
        return Ok(new { ok, result });
    }
}

public class AskRequest
{
    public string Question { get; set; } = string.Empty;
}

public class ChatRequest
{
    public List<ChatMessageDto> Messages { get; set; } = new();
}

public class ChatMessageDto
{
    public string? Role { get; set; }
    public string? Content { get; set; }
}

public class ConfirmCreateRequest
{
    public string Master { get; set; } = string.Empty;
    public Dictionary<string, System.Text.Json.JsonElement>? Values { get; set; }
}
