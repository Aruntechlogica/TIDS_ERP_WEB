namespace ERP.Domain.Entities;

/// <summary>
/// A passwordless sign-in credential (WebAuthn / Windows Hello) — ADM_USER_CREDENTIAL.
///
/// No biometric data is held here. The face/fingerprint is matched on the user's
/// device and never transmitted; only the public key is stored, which cannot be
/// used to impersonate the user.
/// </summary>
public class AdmUserCredential
{
    public string CredentialId { get; set; } = string.Empty;   // UC_CRED_ID (base64)
    public string UserId { get; set; } = string.Empty;         // UC_USER_ID
    public string? CompCode { get; set; }                      // UC_COMP_CODE
    public string PublicKey { get; set; } = string.Empty;      // UC_PUBLIC_KEY (base64)
    public long SignCount { get; set; }                        // UC_SIGN_COUNT
    public string? Aaguid { get; set; }                        // UC_AAGUID
    public string? DeviceName { get; set; }                    // UC_DEVICE_NAME
    public string? CredType { get; set; }                      // UC_CRED_TYPE
    public string? DeleteYn { get; set; }                      // UC_DELETE_YN
    public string? CrUid { get; set; }
    public DateTime? CrDt { get; set; }
    public DateTime? LastUsedDt { get; set; }
}
