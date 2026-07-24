namespace ERP.Domain.Entities;

/// <summary>Salesman master (OM_SALESMAN).</summary>
public class OmSalesman
{
    public string SmCode { get; set; } = string.Empty;    // SM_CODE — key
    public string SmName { get; set; } = string.Empty;    // SM_NAME — NOT NULL
    public string? SmDesc { get; set; }                   // SM_DESC
    public string? SmShortName { get; set; }              // SM_SHORT_NAME — NOT NULL
    public string? SmSupervisorCode { get; set; }         // SM_SUPERVISOR_CODE — another salesman
    public string? SmEmpCode { get; set; }                // SM_EMP_CODE

    public string? SmFrzFlag { get; set; }                // SM_FRZ_FLAG — NOT NULL
    public DateTime? SmFrzFlagDt { get; set; }            // SM_FRZ_FLAG_DT

    // ── Device / POS ──
    public string? SmDeviceId { get; set; }               // SM_DEVICE_ID
    public string? SmAuthPin { get; set; }                // SM_AUTH_PIN

    // ── Audit (SM_CR_UID / SM_CR_DT are NOT NULL) ──
    public string? SmCrUid { get; set; }
    public DateTime? SmCrDt { get; set; }
    public string? SmUpdUid { get; set; }
    public DateTime? SmUpdDt { get; set; }

    // SM_SYS_ID (identity) and SM_REV_NO are intentionally not mapped.
}
