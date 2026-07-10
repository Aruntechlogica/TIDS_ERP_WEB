using System.Threading;
using System.Threading.Tasks;

namespace ERP.Application.Common.Interfaces;

public interface IAuthService
{
    Task<string> LoginAsync(string userId, string password, CancellationToken cancellationToken);
    string GeneratePasswordHash(string password);
}
