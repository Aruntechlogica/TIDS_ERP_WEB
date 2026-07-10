using System;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using ERP.SharedKernel;
using ERP.Contracts;
using ERP.Domain.Entities;
using ERP.Identity;
using ERP.Application.Common.Interfaces;

namespace ERP.Persistence.Services;

/// <summary>
/// Implementation of Identity and JWT lifecycle handling, located in the Persistence layer to manage database transactions.
/// </summary>
public class IdentityService : IIdentityService
{
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly RoleManager<IdentityRole<Guid>> _roleManager;
    private readonly IJwtTokenGenerator _jwtTokenGenerator;
    private readonly ERPDbContext _dbContext;

    public IdentityService(
        UserManager<ApplicationUser> userManager,
        RoleManager<IdentityRole<Guid>> roleManager,
        IJwtTokenGenerator jwtTokenGenerator,
        ERPDbContext dbContext)
    {
        _userManager = userManager;
        _roleManager = roleManager;
        _jwtTokenGenerator = jwtTokenGenerator;
        _dbContext = dbContext;
    }

    public async Task<Result<AuthResponse>> RegisterAsync(
        string email, 
        string password, 
        string firstName, 
        string lastName, 
        string companyName, 
        string currency)
    {
        var existingUser = await _userManager.FindByEmailAsync(email);
        if (existingUser != null)
        {
            return Result.Failure<AuthResponse>(new Error("Auth.DuplicateEmail", "A user with this email address already exists."));
        }

        using var transaction = await _dbContext.Database.BeginTransactionAsync();
        try
        {
            // Create Company
            var company = Company.Create(
                companyName,
                registrationNumber: "TEMP-" + Guid.NewGuid().ToString()[..8].ToUpper(),
                taxId: "TAX-" + Guid.NewGuid().ToString()[..8].ToUpper(),
                address: "N/A",
                phone: "N/A",
                email: email,
                currency: currency);

            _dbContext.Companies.Add(company);
            await _dbContext.SaveChangesAsync();

            // Create Headquarters Branch
            var branch = Branch.Create(
                company.Id,
                name: "Headquarters",
                code: "HQ",
                address: "N/A",
                phone: "N/A",
                email: email);

            _dbContext.Branches.Add(branch);
            await _dbContext.SaveChangesAsync();

            // Create ApplicationUser
            var user = new ApplicationUser
            {
                Id = Guid.NewGuid(),
                UserName = email,
                Email = email,
                FirstName = firstName,
                LastName = lastName,
                CompanyId = company.Id,
                BranchId = branch.Id,
                IsActive = true,
                CreatedBy = "Registration"
            };

            var createResult = await _userManager.CreateAsync(user, password);
            if (!createResult.Succeeded)
            {
                var firstError = createResult.Errors.FirstOrDefault()?.Description ?? "User registration failed.";
                await transaction.RollbackAsync();
                return Result.Failure<AuthResponse>(new Error("Auth.RegistrationFailed", firstError));
            }

            // Verify and seed Admin role
            const string adminRole = "Admin";
            if (!await _roleManager.RoleExistsAsync(adminRole))
            {
                await _roleManager.CreateAsync(new IdentityRole<Guid>(adminRole) { Id = Guid.NewGuid() });
            }

            // Assign Admin role to the registering user
            await _userManager.AddToRoleAsync(user, adminRole);

            // Generate JWT and Refresh token
            var token = _jwtTokenGenerator.GenerateToken(
                user.Id.ToString(), 
                user.Email!, 
                adminRole, 
                user.CompanyId, 
                user.BranchId, 
                out DateTime expiration);

            var refreshToken = _jwtTokenGenerator.GenerateRefreshToken();
            
            // Save refresh token to user record
            user.RefreshToken = refreshToken;
            user.RefreshTokenExpiryTime = DateTime.UtcNow.AddDays(7);
            await _userManager.UpdateAsync(user);

            await transaction.CommitAsync();

            var userDto = new UserDto(
                user.Id,
                user.Email!,
                user.FirstName,
                user.LastName,
                user.FullName,
                user.CompanyId,
                user.BranchId,
                adminRole);

            return Result.Success(new AuthResponse(token, refreshToken, expiration, userDto));
        }
        catch (Exception ex)
        {
            await transaction.RollbackAsync();
            return Result.Failure<AuthResponse>(new Error("Auth.TransactionError", ex.Message));
        }
    }

    public async Task<Result<AuthResponse>> LoginAsync(string email, string password)
    {
        var user = await _userManager.FindByEmailAsync(email);
        if (user == null || !user.IsActive)
        {
            return Result.Failure<AuthResponse>(new Error("Auth.InvalidCredentials", "Invalid email or password."));
        }

        var isPasswordValid = await _userManager.CheckPasswordAsync(user, password);
        if (!isPasswordValid)
        {
            return Result.Failure<AuthResponse>(new Error("Auth.InvalidCredentials", "Invalid email or password."));
        }

        var roles = await _userManager.GetRolesAsync(user);
        var primaryRole = roles.FirstOrDefault() ?? "User";

        var token = _jwtTokenGenerator.GenerateToken(
            user.Id.ToString(), 
            user.Email!, 
            primaryRole, 
            user.CompanyId, 
            user.BranchId, 
            out DateTime expiration);

        var refreshToken = _jwtTokenGenerator.GenerateRefreshToken();

        user.RefreshToken = refreshToken;
        user.RefreshTokenExpiryTime = DateTime.UtcNow.AddDays(7);
        await _userManager.UpdateAsync(user);

        var userDto = new UserDto(
            user.Id,
            user.Email!,
            user.FirstName,
            user.LastName,
            user.FullName,
            user.CompanyId,
            user.BranchId,
            primaryRole);

        return Result.Success(new AuthResponse(token, refreshToken, expiration, userDto));
    }

    public async Task<Result<AuthResponse>> RefreshTokenAsync(string token, string refreshToken)
    {
        var user = await _userManager.Users.FirstOrDefaultAsync(u => u.RefreshToken == refreshToken);
        if (user == null || user.RefreshTokenExpiryTime <= DateTime.UtcNow)
        {
            return Result.Failure<AuthResponse>(new Error("Auth.InvalidRefreshToken", "Refresh token is invalid or has expired."));
        }

        var roles = await _userManager.GetRolesAsync(user);
        var primaryRole = roles.FirstOrDefault() ?? "User";

        var newToken = _jwtTokenGenerator.GenerateToken(
            user.Id.ToString(), 
            user.Email!, 
            primaryRole, 
            user.CompanyId, 
            user.BranchId, 
            out DateTime expiration);

        var newRefreshToken = _jwtTokenGenerator.GenerateRefreshToken();

        user.RefreshToken = newRefreshToken;
        user.RefreshTokenExpiryTime = DateTime.UtcNow.AddDays(7);
        await _userManager.UpdateAsync(user);

        var userDto = new UserDto(
            user.Id,
            user.Email!,
            user.FirstName,
            user.LastName,
            user.FullName,
            user.CompanyId,
            user.BranchId,
            primaryRole);

        return Result.Success(new AuthResponse(newToken, newRefreshToken, expiration, userDto));
    }
}
