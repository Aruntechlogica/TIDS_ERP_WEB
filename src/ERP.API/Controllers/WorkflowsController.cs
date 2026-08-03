using Elsa.Workflows;
using ERP.Workflows.Workflows;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ERP.API.Controllers;

/// <summary>
/// Phase-1 smoke endpoint for the Elsa workflow engine. Proves a code-defined
/// workflow executes end to end. Real trigger-equivalent workflows and the
/// entity-change bridge that dispatches them arrive in later phases.
/// </summary>
[Authorize]
[ApiController]
[Route("api/workflows")]
public class WorkflowsController : ControllerBase
{
    private readonly IServiceProvider _services;

    public WorkflowsController(IServiceProvider services) => _services = services;

    /// <summary>Run the sample workflow and report that the engine is live.</summary>
    [HttpPost("run-demo")]
    public async Task<IActionResult> RunDemo(CancellationToken ct)
    {
        // Resolved lazily: when Workflows:Enabled is false the engine isn't registered.
        var runner = _services.GetService(typeof(IWorkflowRunner)) as IWorkflowRunner;
        if (runner is null)
            return StatusCode(503, new { error = "Workflows are disabled (set Workflows:Enabled = true)." });

        var result = await runner.RunAsync<HelloTriggerWorkflow>(cancellationToken: ct);
        return Ok(new
        {
            ran = true,
            workflow = nameof(HelloTriggerWorkflow),
            status = result.WorkflowState.Status.ToString(),
        });
    }
}
