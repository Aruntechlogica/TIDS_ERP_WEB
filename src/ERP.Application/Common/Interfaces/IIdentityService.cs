using System.Threading.Tasks;
using ERP.SharedKernel;
using ERP.Contracts;

namespace ERP.Application.Common.Interfaces;

/// <summary>
/// Abstract service to handle user registration, authentication, and JWT lifecycle management.
/// </summary>
public interface IIdentityService
{
    Task<Result<AuthResponse>> RegisterAsync(
        string email, 
        string password, 
        string firstName, 
        string lastName, 
        string companyName, 
        string currency);
        
    Task<Result<AuthResponse>> LoginAsync(
        string email, 
        string password);

    Task<Result<AuthResponse>> RefreshTokenAsync(
        string token, 
        string refreshToken);
}
