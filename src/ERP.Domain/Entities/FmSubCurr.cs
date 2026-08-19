namespace ERP.Domain.Entities;

/// <summary>FM_SUB_CURR — currency assigned to a sub-account (read-only lookup).</summary>
public class FmSubCurr
{
    public string? ScurrCurrCode { get; set; }      // SCURR_CURR_CODE (default 'AED')
    public string? ScurrSubAcntCode { get; set; }   // SCURR_SUB_ACNT_CODE
    public int ScurrSysId { get; set; }             // SCURR_SYS_ID
    public string? ScurrFrzFlag { get; set; }       // SCURR_FRZ_FLAG
}
