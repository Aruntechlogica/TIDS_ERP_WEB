using Microsoft.EntityFrameworkCore;

namespace ERP.Workflows.Approvals;

public interface IApprovalService
{
    Task<ApprovalRequest> SubmitAsync(string category, string title, string? description, decimal amount, string currency, string userId, CancellationToken ct = default);
    Task<IReadOnlyList<ApprovalRequest>> GetInboxAsync(string userId, bool isSuperAdmin, CancellationToken ct = default);
    Task<IReadOnlyList<ApprovalRequest>> GetMyRequestsAsync(string userId, CancellationToken ct = default);
    Task<ApprovalRequest?> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task<ApprovalRequest> DecideAsync(Guid requestId, string userId, bool approve, string? comment, CancellationToken ct = default);
}

public class ApprovalService : IApprovalService
{
    private readonly ApprovalsDbContext _db;
    public ApprovalService(ApprovalsDbContext db) => _db = db;

    // Amount-based routing: more money → more sign-offs. Easily tuned in one place.
    private static IReadOnlyList<string> RouteFor(decimal amount) => amount switch
    {
        < 10_000    => new[] { "Manager" },
        < 100_000   => new[] { "Manager", "Director" },
        _           => new[] { "Manager", "Director", "CFO" },
    };

    public async Task<ApprovalRequest> SubmitAsync(string category, string title, string? description, decimal amount, string currency, string userId, CancellationToken ct = default)
    {
        var roles = RouteFor(amount);
        var request = new ApprovalRequest
        {
            Category = category,
            Title = title,
            Description = description,
            Amount = amount,
            Currency = string.IsNullOrWhiteSpace(currency) ? "SAR" : currency,
            RequestedBy = userId,
            CurrentLevel = 1,
            Steps = roles.Select((role, i) => new ApprovalStep
            {
                Level = i + 1,
                RoleName = role,
                State = i == 0 ? StepState.Pending : StepState.Waiting,   // first level is live
            }).ToList(),
        };

        _db.Requests.Add(request);
        await _db.SaveChangesAsync(ct);
        return request;
    }

    public async Task<IReadOnlyList<ApprovalRequest>> GetInboxAsync(string userId, bool isSuperAdmin, CancellationToken ct = default)
    {
        // Pending requests awaiting a decision at their current level.
        // (Role/user targeting can be layered on later; for now any approver sees the queue.)
        return await _db.Requests
            .Include(r => r.Steps)
            .Where(r => r.Status == ApprovalStatus.Pending)
            .OrderByDescending(r => r.RequestedAt)
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyList<ApprovalRequest>> GetMyRequestsAsync(string userId, CancellationToken ct = default) =>
        await _db.Requests
            .Include(r => r.Steps)
            .Where(r => r.RequestedBy == userId)
            .OrderByDescending(r => r.RequestedAt)
            .ToListAsync(ct);

    public async Task<ApprovalRequest?> GetByIdAsync(Guid id, CancellationToken ct = default) =>
        await _db.Requests.Include(r => r.Steps).FirstOrDefaultAsync(r => r.Id == id, ct);

    public async Task<ApprovalRequest> DecideAsync(Guid requestId, string userId, bool approve, string? comment, CancellationToken ct = default)
    {
        var request = await _db.Requests.Include(r => r.Steps).FirstOrDefaultAsync(r => r.Id == requestId, ct)
            ?? throw new InvalidOperationException("Approval request not found.");

        if (request.Status != ApprovalStatus.Pending)
            throw new InvalidOperationException("This request has already been completed.");

        var step = request.Steps.FirstOrDefault(s => s.Level == request.CurrentLevel && s.State == StepState.Pending)
            ?? throw new InvalidOperationException("No pending step at the current level.");

        // Record the decision on the step (append-only history).
        step.DecidedBy = userId;
        step.DecidedAt = DateTime.UtcNow;
        step.Comment = comment;

        if (!approve)
        {
            step.State = StepState.Rejected;
            request.Status = ApprovalStatus.Rejected;
            request.CompletedAt = DateTime.UtcNow;
        }
        else
        {
            step.State = StepState.Approved;
            var next = request.Steps.FirstOrDefault(s => s.Level == request.CurrentLevel + 1);
            if (next is null)
            {
                request.Status = ApprovalStatus.Approved;   // final level cleared
                request.CompletedAt = DateTime.UtcNow;
            }
            else
            {
                request.CurrentLevel += 1;
                next.State = StepState.Pending;              // escalate to the next approver
            }
        }

        await _db.SaveChangesAsync(ct);
        return request;
    }
}
