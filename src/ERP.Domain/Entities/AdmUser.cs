using System;

namespace ERP.Domain.Entities;

public class AdmUser
{
    public string UserId { get; set; } = string.Empty;
    public string UserPwd { get; set; } = string.Empty;
    public string UserGroupId { get; set; } = string.Empty;
    public string UserDesc { get; set; } = string.Empty;
    public string? UserStartMenuId { get; set; }
    public int? UserSession { get; set; }
    public string? UserAskPasswdFlag { get; set; }
    public string UserChangePwdFlag { get; set; } = "N";
    public string? UserTelNo { get; set; }
    public string? UserTelExtn { get; set; }
    public string? UserFaxNo { get; set; }
    public string UserFrzFlag { get; set; } = "N";
    public string? UserCrUid { get; set; }
    public DateTime? UserCrDt { get; set; }
    public string? UserUpdUid { get; set; }
    public DateTime? UserUpdDt { get; set; }
    public int? UserRptSession { get; set; }
    public string? UserEmailId { get; set; }
    public DateTime? UserLastPwdChgDt { get; set; }
    public string? UserEmpCode { get; set; }
    public long? UserEmpSysId { get; set; }
    public string? UserTheme { get; set; }
    public string? UserAlsLangId { get; set; }
    public long? UserSysId { get; set; }
    public string? UserPin { get; set; }
    public string? UserPriceList { get; set; }
    public string? UserPosAdm { get; set; }
    public decimal? UserRowVer { get; set; }
    /// <summary>Legacy web password hash (USER_PWD_WEB). Read-only fallback —
    /// new hashes are written to <see cref="UserTidsPwd"/>.</summary>
    public string? UserPwdWeb { get; set; }

    /// <summary>Current web password hash (USER_TIDS_PWD, BCrypt).</summary>
    public string? UserTidsPwd { get; set; }
    public string? UserIsSuperAdmin { get; set; }
}
