namespace ERP.Workflows.Approvals;

public enum ApprovalStatus { Pending, Approved, Rejected }
public enum StepState { Waiting, Pending, Approved, Rejected, Skipped }

/// <summary>
/// A multi-level approval request (e.g. a Purchase Order awaiting sign-off).
/// The number of levels is decided by the amount at submission time.
/// State is append-only: decisions are recorded on steps, never deleted.
/// </summary>
public class ApprovalRequest
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Category { get; set; } = "PurchaseOrder";
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public decimal Amount { get; set; }
    public string Currency { get; set; } = "SAR";

    public string RequestedBy { get; set; } = string.Empty;
    public DateTime RequestedAt { get; set; } = DateTime.UtcNow;

    public ApprovalStatus Status { get; set; } = ApprovalStatus.Pending;
    public int CurrentLevel { get; set; } = 1;
    public DateTime? CompletedAt { get; set; }

    public List<ApprovalStep> Steps { get; set; } = new();
}

/// <summary>One level in the approval chain.</summary>
public class ApprovalStep
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid RequestId { get; set; }

    public int Level { get; set; }
    public string RoleName { get; set; } = string.Empty;   // e.g. "Manager", "Director", "CFO"
    public StepState State { get; set; } = StepState.Waiting;

    public string? DecidedBy { get; set; }
    public DateTime? DecidedAt { get; set; }
    public string? Comment { get; set; }
}
