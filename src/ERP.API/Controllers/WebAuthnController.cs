using System.Buffers.Text;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Fido2NetLib;
using Fido2NetLib.Objects;
using ERP.Application.Common.Interfaces;
using ERP.Domain.Entities;

namespace ERP.API.Controllers;

/// <summary>
/// Passwordless sign-in with Windows Hello (face / fingerprint) via WebAuthn.
///
/// The biometric never reaches this server: the user's device matches the face
/// or fingerprint locally and returns a signature. We store only a public key.
/// Requires HTTPS — browsers refuse the WebAuthn API over plain HTTP.
/// </summary>
[ApiController]
[Route("api/[controller]")]
public class WebAuthnController : ControllerBase
{
    private readonly IFido2 _fido2;
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IAuthService _auth;

    // Challenges are short-lived and must survive begin → complete.
    private const string RegSession = "fido2.reg";
    private const string LoginSession = "fido2.login";

    public WebAuthnController(IFido2 fido2, IApplicationDbContext db,
        ICurrentUserService currentUser, IAuthService auth)
    {
        _fido2 = fido2; _db = db; _currentUser = currentUser; _auth = auth;
    }

    private static bool IsY(string? f) => string.Equals(f?.Trim(), "Y", StringComparison.OrdinalIgnoreCase);

    // ── My enrolled devices ─────────────────────────────────────────────
    [Authorize]
    [HttpGet("credentials")]
    public async Task<IActionResult> MyCredentials()
    {
        var userId = _currentUser.UserId;
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        var rows = (await _db.AdmUserCredentials.Where(c => c.UserId == userId).ToListAsync())
            .Where(c => !IsY(c.DeleteYn))
            .OrderByDescending(c => c.CrDt)
            .Select(c => new
            {
                id = c.CredentialId,
                deviceName = c.DeviceName,
                type = c.CredType,
                createdAt = c.CrDt,
                lastUsedAt = c.LastUsedDt,
            });
        return Ok(rows);
    }

    // ── Enrol: step 1 — options for the browser ─────────────────────────
    [Authorize]
    [HttpPost("register/begin")]
    public async Task<IActionResult> RegisterBegin()
    {
        var userId = _currentUser.UserId;
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        var user = await _db.AdmUsers.FirstOrDefaultAsync(u => u.UserId == userId);
        if (user is null) return Unauthorized();

        var fidoUser = new Fido2User
        {
            Id = Encoding.UTF8.GetBytes(user.UserId),
            Name = user.UserId,
            DisplayName = user.UserDesc ?? user.UserId,
        };

        // Don't let the same device enrol twice.
        var existing = (await _db.AdmUserCredentials.Where(c => c.UserId == userId).ToListAsync())
            .Where(c => !IsY(c.DeleteYn))
            .Select(c => new PublicKeyCredentialDescriptor(Base64Url.DecodeFromChars(c.CredentialId)))
            .ToList();

        var options = _fido2.RequestNewCredential(new RequestNewCredentialParams
        {
            User = fidoUser,
            ExcludeCredentials = existing,
            AuthenticatorSelection = new AuthenticatorSelection
            {
                // Windows Hello / built-in sensor, with a real user check (face, fingerprint or PIN).
                AuthenticatorAttachment = AuthenticatorAttachment.Platform,
                UserVerification = UserVerificationRequirement.Required,
                ResidentKey = ResidentKeyRequirement.Preferred,
            },
            AttestationPreference = AttestationConveyancePreference.None,
        });

        HttpContext.Session.SetString(RegSession, options.ToJson());
        return Ok(options);
    }

    // ── Enrol: step 2 — verify and store the PUBLIC KEY ─────────────────
    [Authorize]
    [HttpPost("register/complete")]
    public async Task<IActionResult> RegisterComplete([FromBody] RegisterCompleteRequest req)
    {
        var userId = _currentUser.UserId;
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        var json = HttpContext.Session.GetString(RegSession);
        if (string.IsNullOrEmpty(json)) return BadRequest("Registration expired. Please try again.");
        var options = CredentialCreateOptions.FromJson(json);

        try
        {
            var result = await _fido2.MakeNewCredentialAsync(new MakeNewCredentialParams
            {
                AttestationResponse = req.Attestation,
                OriginalOptions = options,
                IsCredentialIdUniqueToUserCallback = async (args, _) =>
                {
                    var id = Base64Url.EncodeToString(args.CredentialId);
                    var hit = await _db.AdmUserCredentials
                        .Where(c => c.CredentialId == id).Select(c => c.CredentialId).FirstOrDefaultAsync();
                    return hit is null;
                },
            });

            _db.AdmUserCredentials.Add(new AdmUserCredential
            {
                CredentialId = Base64Url.EncodeToString(result.Id),
                UserId = userId,
                CompCode = _currentUser.CompCode,
                PublicKey = Base64Url.EncodeToString(result.PublicKey),
                SignCount = result.SignCount,
                Aaguid = result.AaGuid.ToString(),
                DeviceName = string.IsNullOrWhiteSpace(req.DeviceName) ? "Windows Hello" : req.DeviceName.Trim(),
                CredType = "Platform",
                DeleteYn = "N",
                CrUid = userId,
                CrDt = DateTime.Now,
            });
            await _db.SaveChangesAsync(default);

            HttpContext.Session.Remove(RegSession);
            return Ok(new { message = "Device enrolled." });
        }
        catch (Exception ex)
        {
            return BadRequest($"Could not enrol this device: {ex.Message}");
        }
    }

    // ── Remove a device — flagged, never deleted ────────────────────────
    [Authorize]
    [HttpDelete("credentials/{id}")]
    public async Task<IActionResult> RemoveCredential(string id)
    {
        var userId = _currentUser.UserId;
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        var cred = await _db.AdmUserCredentials
            .FirstOrDefaultAsync(c => c.CredentialId == id && c.UserId == userId);
        if (cred is null) return NotFound();

        cred.DeleteYn = "Y";                 // keep the row and its history
        await _db.SaveChangesAsync(default);
        return Ok(new { message = "Device removed." });
    }

    // ── Sign in: step 1 ─────────────────────────────────────────────────
    [AllowAnonymous]
    [HttpPost("login/begin")]
    public async Task<IActionResult> LoginBegin([FromBody] LoginBeginRequest req)
    {
        var creds = new List<PublicKeyCredentialDescriptor>();

        if (!string.IsNullOrWhiteSpace(req.UserId))
        {
            var uid = req.UserId.Trim().ToUpperInvariant();

            // Does this user exist at all? Answer vaguely — we must not let an
            // anonymous caller probe which user IDs are valid.
            var known = await _db.AdmUsers.Where(u => u.UserId == uid)
                .Select(u => u.UserId).FirstOrDefaultAsync();

            creds = (await _db.AdmUserCredentials.Where(c => c.UserId == uid).ToListAsync())
                .Where(c => !IsY(c.DeleteYn))
                .Select(c => new PublicKeyCredentialDescriptor(Base64Url.DecodeFromChars(c.CredentialId)))
                .ToList();

            if (creds.Count == 0)
                return BadRequest(known is null
                    ? "NO_CREDENTIALS"       // same code either way — no user enumeration
                    : "NO_CREDENTIALS");
        }

        var options = _fido2.GetAssertionOptions(new GetAssertionOptionsParams
        {
            AllowedCredentials = creds,
            UserVerification = UserVerificationRequirement.Required,
        });

        HttpContext.Session.SetString(LoginSession, options.ToJson());
        return Ok(options);
    }

    // ── Sign in: step 2 — verify signature, issue the ERP token ─────────
    [AllowAnonymous]
    [HttpPost("login/complete")]
    public async Task<IActionResult> LoginComplete([FromBody] LoginCompleteRequest req)
    {
        var json = HttpContext.Session.GetString(LoginSession);
        if (string.IsNullOrEmpty(json)) return BadRequest("Sign-in expired. Please try again.");
        var options = AssertionOptions.FromJson(json);

        var credId = Base64Url.EncodeToString(req.Assertion.RawId);
        var cred = await _db.AdmUserCredentials.FirstOrDefaultAsync(c => c.CredentialId == credId);
        if (cred is null || IsY(cred.DeleteYn)) return Unauthorized("Unknown device.");

        try
        {
            var result = await _fido2.MakeAssertionAsync(new MakeAssertionParams
            {
                AssertionResponse = req.Assertion,
                OriginalOptions = options,
                StoredPublicKey = Base64Url.DecodeFromChars(cred.PublicKey),
                StoredSignatureCounter = (uint)cred.SignCount,
                IsUserHandleOwnerOfCredentialIdCallback = (args, _) =>
                    Task.FromResult(Encoding.UTF8.GetString(args.UserHandle) == cred.UserId),
            });

            // Counter + last-used: detect cloned authenticators.
            cred.SignCount = result.SignCount;
            cred.LastUsedDt = DateTime.Now;
            await _db.SaveChangesAsync(default);

            var user = await _db.AdmUsers.FirstOrDefaultAsync(u => u.UserId == cred.UserId);
            if (user is null) return Unauthorized("User not found.");
            if (user.UserFrzFlag == "Y") return Unauthorized("Account is frozen.");

            // Reuse the normal token pipeline, scoped to the enrolment company.
            // (Biometric sign-in uses the standard 8-hour session; remember-me longer
            // sessions apply to password login.)
            var token = string.IsNullOrEmpty(cred.CompCode)
                ? await _auth.LoginWithoutPasswordAsync(cred.UserId, default)
                : await _auth.SelectCompanyAsync(cred.UserId, cred.CompCode, remember: false, default);

            HttpContext.Session.Remove(LoginSession);
            return Ok(new { token });
        }
        catch (Exception ex)
        {
            return Unauthorized($"Sign-in failed: {ex.Message}");
        }
    }
}

public class RegisterCompleteRequest
{
    public AuthenticatorAttestationRawResponse Attestation { get; set; } = default!;
    public string? DeviceName { get; set; }
}

public class LoginBeginRequest
{
    public string? UserId { get; set; }
}

public class LoginCompleteRequest
{
    public AuthenticatorAssertionRawResponse Assertion { get; set; } = default!;
}
