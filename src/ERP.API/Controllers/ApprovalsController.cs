using System;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ERP.Application.Common.Interfaces;
using ERP.Workflows.Approvals;

namespace ERP.API.Controllers;

/// <summary>
/// Approval Center — submit multi-level approval requests, view your inbox,
/// and approve/reject. Secured by the ERP JWT (the Elsa engine is never exposed).
/// </summary>
[Authorize]
[ApiController]
[Route("api/[controller]")]
public class ApprovalsController : ControllerBase
{
    private readonly IApprovalService _approvals;
    private readonly ICurrentUserService _currentUser;

    public ApprovalsController(IApprovalService approvals, ICurrentUserService currentUser)
    {
        _approvals = approvals;
        _currentUser = currentUser;
    }

    private string Uid => _currentUser.UserId ?? "SYSTEM";
    private bool IsSuperAdmin => User.HasClaim("IsSuperAdmin", "true");

    // ── Submit a new request ────────────────────────────────────────────
    [HttpPost]
    public async Task<IActionResult> Submit([FromBody] SubmitApprovalRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Title)) return BadRequest("Title is required.");
        if (req.Amount < 0) return BadRequest("Amount must be positive.");

        var r = await _approvals.SubmitAsync(
            string.IsNullOrWhiteSpace(req.Category) ? "PurchaseOrder" : req.Category,
            req.Title, req.Description, req.Amount, req.Currency, Uid);
        return Ok(Map(r));
    }

    // ── My approval inbox (things awaiting a decision) ──────────────────
    [HttpGet("inbox")]
    public async Task<IActionResult> Inbox()
    {
        var list = await _approvals.GetInboxAsync(Uid, IsSuperAdmin);
        return Ok(list.Select(Map));
    }

    // ── Requests I raised ───────────────────────────────────────────────
    [HttpGet("mine")]
    public async Task<IActionResult> Mine()
    {
        var list = await _approvals.GetMyRequestsAsync(Uid);
        return Ok(list.Select(Map));
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Get(Guid id)
    {
        var r = await _approvals.GetByIdAsync(id);
        return r is null ? NotFound() : Ok(Map(r));
    }

    // ── Approve / reject the current level ──────────────────────────────
    [HttpPost("{id:guid}/decision")]
    public async Task<IActionResult> Decide(Guid id, [FromBody] DecisionRequest body)
    {
        try
        {
            var r = await _approvals.DecideAsync(id, Uid, body.Approve, body.Comment);
            return Ok(Map(r));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(ex.Message);
        }
    }

    private static object Map(ApprovalRequest r) => new
    {
        id = r.Id,
        category = r.Category,
        title = r.Title,
        description = r.Description,
        amount = r.Amount,
        currency = r.Currency,
        requestedBy = r.RequestedBy,
        requestedAt = r.RequestedAt,
        status = r.Status.ToString(),
        currentLevel = r.CurrentLevel,
        completedAt = r.CompletedAt,
        steps = r.Steps.OrderBy(s => s.Level).Select(s => new
        {
            level = s.Level,
            role = s.RoleName,
            state = s.State.ToString(),
            decidedBy = s.DecidedBy,
            decidedAt = s.DecidedAt,
            comment = s.Comment,
        }),
    };
}

public class SubmitApprovalRequest
{
    public string Category { get; set; } = "PurchaseOrder";
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public decimal Amount { get; set; }
    public string Currency { get; set; } = "SAR";
}

public class DecisionRequest
{
    public bool Approve { get; set; }
    public string? Comment { get; set; }
}
