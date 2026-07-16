using Microsoft.EntityFrameworkCore;

namespace ERP.Workflows.Approvals;

/// <summary>
/// SQLite store for the Approval Center — separate from the Oracle ERP database,
/// consistent with keeping workflow state out of the core ERP schema.
/// </summary>
public class ApprovalsDbContext : DbContext
{
    public ApprovalsDbContext(DbContextOptions<ApprovalsDbContext> options) : base(options) { }

    public DbSet<ApprovalRequest> Requests => Set<ApprovalRequest>();
    public DbSet<ApprovalStep> Steps => Set<ApprovalStep>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<ApprovalRequest>(e =>
        {
            e.ToTable("APPROVAL_REQUEST");
            e.HasKey(x => x.Id);
            e.Property(x => x.Amount).HasConversion<double>();
            e.HasMany(x => x.Steps).WithOne().HasForeignKey(s => s.RequestId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<ApprovalStep>(e =>
        {
            e.ToTable("APPROVAL_STEP");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.RequestId);
        });
    }
}
