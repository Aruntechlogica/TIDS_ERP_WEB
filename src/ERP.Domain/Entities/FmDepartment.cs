namespace ERP.Domain.Entities;

/// <summary>
/// Department master (FM_DEPARTMENT) — the child of a division, keyed by
/// company + division + department code.
/// </summary>
public class FmDepartment
{
    public string CompCode { get; set; } = string.Empty;  // DEPT_COMP_CODE
    public string DivnCode { get; set; } = string.Empty;  // DEPT_DIVN_CODE
    public string DeptCode { get; set; } = string.Empty;  // DEPT_CODE
    public string DeptName { get; set; } = string.Empty;  // DEPT_NAME — NOT NULL
    public string? DeptShortName { get; set; }            // DEPT_SHORT_NAME — NOT NULL
    public string? DeptHeader { get; set; }               // DEPT_HEADER — NOT NULL
    public string? DeptIncharge { get; set; }             // DEPT_INCHARGE
    public string? FrzFlag { get; set; }                  // DEPT_FRZ_FLAG

    // ── Audit (DEPT_CR_UID / DEPT_CR_DT are NOT NULL) ──
    public string? DeptCrUid { get; set; }
    public DateTime? DeptCrDt { get; set; }
    public string? DeptUpdUid { get; set; }
    public DateTime? DeptUpdDt { get; set; }
}
