using System.Threading;
using System.Threading.Tasks;

namespace ERP.Application.Common.Interfaces;

public interface IAuthService
{
    Task<string> LoginAsync(string userId, string password, bool remember, CancellationToken cancellationToken);
    string GeneratePasswordHash(string password);

    /// <summary>
    /// Issues a new token scoped to the given company. The user's membership of
    /// that company (ADM_USER_COMP) is verified server-side, so the active
    /// company cannot be spoofed by the client.
    /// </summary>
    Task<string> SelectCompanyAsync(string userId, string compCode, bool remember, CancellationToken cancellationToken);

    /// <summary>
    /// Issues a token for a user whose identity has already been proven by a
    /// stronger factor than a password (WebAuthn / Windows Hello). Callers MUST
    /// have verified the assertion signature before calling this.
    /// </summary>
    Task<string> LoginWithoutPasswordAsync(string userId, CancellationToken cancellationToken);
}
