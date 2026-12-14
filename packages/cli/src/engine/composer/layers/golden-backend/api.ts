import type { FileOperation } from '../../operations.js';
import { NUGET_VERSIONS } from '../../../../versions.js';

export function getGoldenApiOperations(database: 'postgresql' | 'sqlite'): FileOperation[] {
  const defaultProvider = database === 'postgresql' ? 'PostgreSQL' : 'SQLite';
  const defaultConnection =
    database === 'postgresql'
      ? 'Host=localhost;Port=5432;Database=appdb;Username=postgres;Password=change-me'
      : 'Data Source=app.db';

  const apiCsproj = `<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\\Application\\Application.csproj" />
    <ProjectReference Include="..\\Infrastructure\\Infrastructure.csproj" />
    <ProjectReference Include="..\\Infrastructure.Migrations.PostgreSQL\\Infrastructure.Migrations.PostgreSQL.csproj" />
    <ProjectReference Include="..\\Infrastructure.Migrations.SQLite\\Infrastructure.Migrations.SQLite.csproj" />
    <PackageReference Include="Microsoft.AspNetCore.Authentication.JwtBearer" Version="${NUGET_VERSIONS['Microsoft.AspNetCore.Authentication.JwtBearer']}" />
    <PackageReference Include="Microsoft.Bcl.Cryptography" Version="${NUGET_VERSIONS['Microsoft.Bcl.Cryptography']}" />
    <PackageReference Include="Microsoft.AspNetCore.OpenApi" Version="${NUGET_VERSIONS['Microsoft.AspNetCore.OpenApi']}" />
    <PackageReference Include="Microsoft.EntityFrameworkCore.Design" Version="${NUGET_VERSIONS['Microsoft.EntityFrameworkCore.Design']}">
      <PrivateAssets>all</PrivateAssets>
      <IncludeAssets>runtime; build; native; contentfiles; analyzers; buildtransitive</IncludeAssets>
    </PackageReference>
    <PackageReference Include="OpenTelemetry.Exporter.OpenTelemetryProtocol" Version="${NUGET_VERSIONS['OpenTelemetry.Exporter.OpenTelemetryProtocol']}" />
    <PackageReference Include="OpenTelemetry.Extensions.Hosting" Version="${NUGET_VERSIONS['OpenTelemetry.Extensions.Hosting']}" />
    <PackageReference Include="OpenTelemetry.Instrumentation.AspNetCore" Version="${NUGET_VERSIONS['OpenTelemetry.Instrumentation.AspNetCore']}" />
    <PackageReference Include="Scalar.AspNetCore" Version="${NUGET_VERSIONS['Scalar.AspNetCore']}" />
  </ItemGroup>
</Project>
`;

  const correlationMiddleware = `namespace API.Middleware;

public class CorrelationIdMiddleware
{
    public const string HeaderName = "X-Correlation-Id";
    private readonly RequestDelegate _next;
    private readonly ILogger<CorrelationIdMiddleware> _logger;

    public CorrelationIdMiddleware(RequestDelegate next, ILogger<CorrelationIdMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        var correlationId = context.Request.Headers.TryGetValue(HeaderName, out var existing) &&
                            !string.IsNullOrWhiteSpace(existing.ToString())
            ? existing.ToString().Trim()
            : Guid.NewGuid().ToString("N");

        context.TraceIdentifier = correlationId;
        context.Response.OnStarting(() =>
        {
            context.Response.Headers[HeaderName] = correlationId;
            return Task.CompletedTask;
        });

        using (_logger.BeginScope(new Dictionary<string, object> { ["CorrelationId"] = correlationId }))
        {
            await _next(context);
        }
    }
}
`;

  const jwtTokenService = `using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Domain.Entities;
using Microsoft.IdentityModel.Tokens;

namespace API.Auth;

public sealed record JwtOptions(
    string Key,
    string Issuer,
    string Audience,
    int ExpiresMinutes,
    int RefreshDays);

public class JwtTokenService
{
    private readonly JwtOptions _options;

    public JwtTokenService(JwtOptions options)
    {
        _options = options;
    }

    public (string Token, DateTime ExpiresAtUtc) CreateAccessToken(
        User user,
        IReadOnlyCollection<string> roles,
        IReadOnlyCollection<string> permissions)
    {
        var expiresAtUtc = DateTime.UtcNow.AddMinutes(_options.ExpiresMinutes);
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email),
            new(JwtRegisteredClaimNames.Name, user.DisplayName),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
        };

        foreach (var role in roles)
        {
            claims.Add(new Claim(ClaimTypes.Role, role));
        }

        foreach (var permission in permissions)
        {
            claims.Add(new Claim("permission", permission));
        }

        var credentials = new SigningCredentials(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_options.Key)),
            SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(
            issuer: _options.Issuer,
            audience: _options.Audience,
            claims: claims,
            expires: expiresAtUtc,
            signingCredentials: credentials);

        return (new JwtSecurityTokenHandler().WriteToken(token), expiresAtUtc);
    }

    public (string RawToken, string TokenHash, DateTime ExpiresAtUtc) CreateRefreshToken()
    {
        var bytes = RandomNumberGenerator.GetBytes(48);
        var raw = Convert.ToBase64String(bytes)
            .Replace('+', '-')
            .Replace('/', '_')
            .TrimEnd('=');
        return (raw, HashToken(raw), DateTime.UtcNow.AddDays(_options.RefreshDays));
    }

    public static string HashToken(string rawToken)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken));
        return Convert.ToHexStringLower(bytes);
    }
}
`;

  const permissionAuth = `using Microsoft.AspNetCore.Authorization;

namespace API.Auth;

public static class Permissions
{
    public const string ProductsRead = "products.read";
    public const string ProductsWrite = "products.write";
    public const string ProductsDelete = "products.delete";
    public const string StorageUpload = "storage.upload";
    public const string UsersRead = "users.read";
    public const string UsersManage = "users.manage";

    public static readonly string[] All =
    [
        ProductsRead,
        ProductsWrite,
        ProductsDelete,
        StorageUpload,
        UsersRead,
        UsersManage,
    ];
}

public static class AuthorizationExtensions
{
    public static void AddGoldenAuthorizationPolicies(this AuthorizationOptions options)
    {
        foreach (var permission in Permissions.All)
        {
            options.AddPolicy(permission, policy =>
                policy.RequireAssertion(ctx =>
                    ctx.User.IsInRole("Admin") ||
                    ctx.User.HasClaim("permission", permission)));
        }
    }
}
`;

  const authController = `using System.Security.Claims;
using API.Auth;
using Application.Auth;
using Application.Common.Interfaces;
using Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace API.Controllers;

[ApiController]
[Route("api/v1/auth")]
[EnableRateLimiting("auth")]
public class AuthController : ControllerBase
{
    private readonly IUserRepository _users;
    private readonly IRoleRepository _roles;
    private readonly IRefreshTokenRepository _refreshTokens;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IBackgroundJobQueue _jobs;
    private readonly JwtTokenService _tokens;

    public AuthController(
        IUserRepository users,
        IRoleRepository roles,
        IRefreshTokenRepository refreshTokens,
        IUnitOfWork unitOfWork,
        IPasswordHasher passwordHasher,
        IBackgroundJobQueue jobs,
        JwtTokenService tokens)
    {
        _users = users;
        _roles = roles;
        _refreshTokens = refreshTokens;
        _unitOfWork = unitOfWork;
        _passwordHasher = passwordHasher;
        _jobs = jobs;
        _tokens = tokens;
    }

    [HttpPost("register")]
    public async Task<ActionResult<AuthResponse>> Register(
        [FromBody] RegisterRequest request,
        CancellationToken cancellationToken)
    {
        var email = NormalizeEmail(request.Email);
        if (!IsValidEmail(email) || request.Password.Length < 8 || string.IsNullOrWhiteSpace(request.DisplayName))
        {
            return BadRequest(Problem(
                title: "Validation Error",
                detail: "A valid email, a display name, and a password of at least 8 characters are required.",
                statusCode: 400));
        }

        if (await _users.GetByNormalizedEmailWithRolesAsync(email, cancellationToken) != null)
        {
            return Conflict(Problem(
                title: "Account Already Exists",
                detail: "An account with that email address already exists.",
                statusCode: 409));
        }

        var defaultRoles = await _roles.GetByNormalizedNamesAsync(new[] { "USER" }, cancellationToken);
        var user = new User
        {
            Email = request.Email.Trim(),
            NormalizedEmail = email,
            DisplayName = request.DisplayName.Trim(),
            PasswordHash = _passwordHasher.Hash(request.Password),
            Role = "User",
        };
        foreach (var role in defaultRoles)
        {
            user.UserRoles.Add(new UserRole { User = user, Role = role });
        }

        await _users.AddAsync(user, cancellationToken);
        var response = await IssueSessionAsync(user, cancellationToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);

        await _jobs.EnqueueAsync(async (sp, ct) =>
        {
            var sender = sp.GetRequiredService<IEmailSender>();
            await sender.SendAsync(user.Email, "Welcome!", $"<p>Welcome, {user.DisplayName}.</p>", ct);
        }, cancellationToken);

        return Created("/api/v1/auth/me", response);
    }

    [HttpPost("login")]
    public async Task<ActionResult<AuthResponse>> Login(
        [FromBody] LoginRequest request,
        CancellationToken cancellationToken)
    {
        var user = await _users.GetByNormalizedEmailWithRolesAsync(NormalizeEmail(request.Email), cancellationToken);
        if (user == null || !user.IsActive || !_passwordHasher.Verify(request.Password, user.PasswordHash))
        {
            return Unauthorized(Problem(
                title: "Invalid Credentials",
                detail: "Email or password is incorrect.",
                statusCode: 401));
        }

        var response = await IssueSessionAsync(user, cancellationToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
        return Ok(response);
    }

    [HttpPost("refresh")]
    public async Task<ActionResult<AuthResponse>> Refresh(
        [FromBody] RefreshTokenRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.RefreshToken))
        {
            return Unauthorized();
        }

        var hash = JwtTokenService.HashToken(request.RefreshToken);
        var existing = await _refreshTokens.GetByTokenHashAsync(hash, cancellationToken);
        if (existing == null)
        {
            return Unauthorized();
        }

        if (!existing.IsActive)
        {
            // Token reuse detection: revoke all active sessions for the user.
            await _refreshTokens.RevokeActiveForUserAsync(existing.UserId, DateTime.UtcNow, cancellationToken);
            await _unitOfWork.SaveChangesAsync(cancellationToken);
            return Unauthorized(Problem(
                title: "Invalid Refresh Token",
                detail: "Refresh token has expired or was revoked.",
                statusCode: 401));
        }

        var user = await _users.GetByIdWithRolesAsync(existing.UserId, track: true, cancellationToken);
        if (user == null || !user.IsActive)
        {
            return Unauthorized();
        }

        var (rawNew, newHash, newExpires) = _tokens.CreateRefreshToken();
        existing.RevokedAtUtc = DateTime.UtcNow;
        existing.ReplacedByTokenHash = newHash;

        await _refreshTokens.AddAsync(new RefreshToken
        {
            UserId = user.Id,
            TokenHash = newHash,
            ExpiresAtUtc = newExpires,
        }, cancellationToken);

        var response = BuildAuthResponse(user, rawNew);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
        return Ok(response);
    }

    [HttpPost("logout")]
    public async Task<IActionResult> Logout(
        [FromBody] LogoutRequest request,
        CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(request.RefreshToken))
        {
            var existing = await _refreshTokens.GetByTokenHashAsync(
                JwtTokenService.HashToken(request.RefreshToken),
                cancellationToken);
            if (existing != null && existing.RevokedAtUtc == null)
            {
                existing.RevokedAtUtc = DateTime.UtcNow;
                await _unitOfWork.SaveChangesAsync(cancellationToken);
            }
        }
        return NoContent();
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<ActionResult<AuthUserDto>> Me(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();
        var user = await _users.GetByIdWithRolesAsync(userId.Value, track: false, cancellationToken);
        return user == null ? Unauthorized() : Ok(ToDto(user));
    }

    [Authorize]
    [HttpPut("profile")]
    public async Task<ActionResult<AuthUserDto>> UpdateProfile(
        [FromBody] UpdateProfileRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.DisplayName))
        {
            return BadRequest(Problem(title: "Validation Error", detail: "Display name is required.", statusCode: 400));
        }

        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();
        var user = await _users.GetByIdWithRolesAsync(userId.Value, track: true, cancellationToken);
        if (user == null) return Unauthorized();

        user.DisplayName = request.DisplayName.Trim();
        await _unitOfWork.SaveChangesAsync(cancellationToken);
        return Ok(ToDto(user));
    }

    [Authorize]
    [HttpPost("change-password")]
    public async Task<IActionResult> ChangePassword(
        [FromBody] ChangePasswordRequest request,
        CancellationToken cancellationToken)
    {
        if (request.NewPassword.Length < 8)
        {
            return BadRequest(Problem(
                title: "Validation Error",
                detail: "New password must be at least 8 characters.",
                statusCode: 400));
        }

        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();
        var user = await _users.GetByIdWithRolesAsync(userId.Value, track: true, cancellationToken);
        if (user == null || !_passwordHasher.Verify(request.CurrentPassword, user.PasswordHash))
        {
            return BadRequest(Problem(
                title: "Invalid Password",
                detail: "Current password is incorrect.",
                statusCode: 400));
        }

        user.PasswordHash = _passwordHasher.Hash(request.NewPassword);
        await _refreshTokens.RevokeActiveForUserAsync(user.Id, DateTime.UtcNow, cancellationToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    private async Task<AuthResponse> IssueSessionAsync(User user, CancellationToken cancellationToken)
    {
        var (rawRefresh, refreshHash, refreshExpires) = _tokens.CreateRefreshToken();
        await _refreshTokens.AddAsync(new RefreshToken
        {
            User = user,
            TokenHash = refreshHash,
            ExpiresAtUtc = refreshExpires,
        }, cancellationToken);
        return BuildAuthResponse(user, rawRefresh);
    }

    private AuthResponse BuildAuthResponse(User user, string rawRefresh)
    {
        var (roles, permissions) = ExtractRbac(user);
        var (accessToken, expiresAtUtc) = _tokens.CreateAccessToken(user, roles, permissions);
        return new AuthResponse(accessToken, rawRefresh, expiresAtUtc, ToDto(user));
    }

    private static (List<string> Roles, List<string> Permissions) ExtractRbac(User user)
    {
        var roles = user.UserRoles.Select(ur => ur.Role.Name).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (roles.Count == 0 && !string.IsNullOrWhiteSpace(user.Role))
        {
            roles.Add(user.Role);
        }
        var permissions = user.UserRoles
            .SelectMany(ur => ur.Role.RolePermissions)
            .Select(rp => rp.Permission.Code)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        return (roles, permissions);
    }

    private static AuthUserDto ToDto(User user)
    {
        var (roles, permissions) = ExtractRbac(user);
        return new AuthUserDto(user.Id, user.Email, user.DisplayName, roles.FirstOrDefault() ?? user.Role, roles, permissions);
    }

    private Guid? GetCurrentUserId()
    {
        var subject = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(subject, out var userId) ? userId : null;
    }

    private static string NormalizeEmail(string? email) => (email ?? string.Empty).Trim().ToLowerInvariant();

    private static bool IsValidEmail(string email)
    {
        var at = email.IndexOf('@');
        return at > 0 && at < email.Length - 1 && email.IndexOf('.', at) > at + 1;
    }
}
`;

  const productsController = `using API.Auth;
using API.Jobs;
using Application.Common.Interfaces;
using Application.Products;
using Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace API.Controllers;

[ApiController]
[Route("api/v1/[controller]")]
public class ProductsController : ControllerBase
{
    private readonly IProductRepository _products;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICacheService _cache;

    public ProductsController(
        IProductRepository products,
        IUnitOfWork unitOfWork,
        ICacheService cache)
    {
        _products = products;
        _unitOfWork = unitOfWork;
        _cache = cache;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResult<ProductDto>>> GetAll(
        [FromQuery] string? search = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken cancellationToken = default)
    {
        var safePage = Math.Max(1, page);
        var safePageSize = Math.Clamp(pageSize, 1, 100);
        var cacheKey = string.IsNullOrWhiteSpace(search) && safePage == 1 && safePageSize == 10
            ? "products:page1"
            : null;

        if (cacheKey != null)
        {
            var cached = await _cache.GetAsync<PagedResult<ProductDto>>(cacheKey, cancellationToken);
            if (cached != null) return Ok(cached);
        }

        var (items, totalCount) = await _products.GetPagedAsync(search, safePage, safePageSize, cancellationToken);
        var totalPages = Math.Max(1, (int)Math.Ceiling(totalCount / (double)safePageSize));
        var result = new PagedResult<ProductDto>(
            items.Select(ToDto).ToList(),
            safePage,
            safePageSize,
            totalCount,
            totalPages);

        if (cacheKey != null)
        {
            await _cache.SetAsync(cacheKey, result, TimeSpan.FromSeconds(30), cancellationToken);
        }

        return Ok(result);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ProductDto>> GetById(Guid id, CancellationToken cancellationToken)
    {
        var product = await _products.GetByIdAsync(id, track: false, cancellationToken);
        return product == null ? NotFound() : Ok(ToDto(product));
    }

    [Authorize(Policy = Permissions.ProductsWrite)]
    [HttpPost]
    public async Task<ActionResult<ProductDto>> Create(
        [FromBody] CreateProductRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Name) || request.Price < 0)
        {
            return BadRequest(Problem(
                title: "Validation Error",
                detail: "Product name is required and price cannot be negative.",
                statusCode: 400));
        }

        var product = new Product
        {
            Name = request.Name.Trim(),
            Description = request.Description?.Trim() ?? string.Empty,
            Price = request.Price,
            ImageUrl = string.IsNullOrWhiteSpace(request.ImageUrl) ? null : request.ImageUrl.Trim(),
        };
        await _products.AddAsync(product, cancellationToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
        await _cache.RemoveAsync("products:page1", cancellationToken);
        return CreatedAtAction(nameof(GetById), new { id = product.Id }, ToDto(product));
    }

    [Authorize(Policy = Permissions.ProductsWrite)]
    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ProductDto>> Update(
        Guid id,
        [FromBody] UpdateProductRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Name) || request.Price < 0)
        {
            return BadRequest(Problem(
                title: "Validation Error",
                detail: "Product name is required and price cannot be negative.",
                statusCode: 400));
        }

        var product = await _products.GetByIdAsync(id, track: true, cancellationToken);
        if (product == null) return NotFound();

        product.Name = request.Name.Trim();
        product.Description = request.Description?.Trim() ?? string.Empty;
        product.Price = request.Price;
        product.ImageUrl = string.IsNullOrWhiteSpace(request.ImageUrl) ? null : request.ImageUrl.Trim();
        product.UpdatedAtUtc = DateTime.UtcNow;

        await _unitOfWork.SaveChangesAsync(cancellationToken);
        await _cache.RemoveAsync("products:page1", cancellationToken);
        return Ok(ToDto(product));
    }

    [Authorize(Policy = Permissions.ProductsDelete)]
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var product = await _products.GetByIdAsync(id, track: true, cancellationToken);
        if (product == null) return NotFound();

        _products.Remove(product);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
        await _cache.RemoveAsync("products:page1", cancellationToken);
        return NoContent();
    }

    private static ProductDto ToDto(Product product) =>
        new(product.Id, product.Name, product.Description, product.Price, product.ImageUrl, product.CreatedAtUtc, product.UpdatedAtUtc);
}
`;

  const storageController = `using API.Auth;
using API.Jobs;
using Application.Common.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace API.Controllers;

[ApiController]
[Route("api/v1/storage")]
public class StorageController : ControllerBase
{
    private const long MaxUploadBytes = 5 * 1024 * 1024;
    private static readonly HashSet<string> AllowedExtensions =
        new(StringComparer.OrdinalIgnoreCase) { ".png", ".jpg", ".jpeg", ".webp", ".gif", ".pdf" };

    private readonly IStorageService _storage;

    public StorageController(IStorageService storage)
    {
        _storage = storage;
    }

    [Authorize(Policy = Permissions.StorageUpload)]
    [HttpPost("upload")]
    [RequestSizeLimit(MaxUploadBytes)]
    public async Task<ActionResult<StoredObjectResult>> Upload(
        IFormFile file,
        CancellationToken cancellationToken)
    {
        if (file == null || file.Length == 0 || file.Length > MaxUploadBytes)
        {
            return BadRequest(Problem(
                title: "Invalid File",
                detail: "File must be non-empty and at most 5 MB.",
                statusCode: 400));
        }

        var ext = Path.GetExtension(file.FileName);
        if (string.IsNullOrWhiteSpace(ext) || !AllowedExtensions.Contains(ext))
        {
            return BadRequest(Problem(
                title: "Unsupported File Type",
                detail: "Allowed extensions: .png, .jpg, .jpeg, .webp, .gif, .pdf.",
                statusCode: 400));
        }

        var key = $"uploads/{DateTime.UtcNow:yyyy/MM}/{Guid.NewGuid():N}{ext.ToLowerInvariant()}";
        await using var stream = file.OpenReadStream();
        var result = await _storage.UploadAsync(
            key,
            stream,
            string.IsNullOrWhiteSpace(file.ContentType) ? "application/octet-stream" : file.ContentType,
            cancellationToken);
        return Ok(result);
    }

    [HttpGet("{*key}")]
    public async Task<IActionResult> Download(string key, CancellationToken cancellationToken)
    {
        var obj = await _storage.OpenReadAsync(key, cancellationToken);
        if (obj == null) return NotFound();
        return File(obj.Content, obj.ContentType, enableRangeProcessing: true);
    }
}
`;

  const adminController = `using API.Auth;
using Application.Admin;
using Application.Common.Interfaces;
using Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace API.Controllers;

[ApiController]
[Route("api/v1/admin")]
[Authorize(Policy = Permissions.UsersManage)]
public class AdminController : ControllerBase
{
    private readonly IUserRepository _users;
    private readonly IRoleRepository _roles;
    private readonly IUnitOfWork _unitOfWork;

    public AdminController(IUserRepository users, IRoleRepository roles, IUnitOfWork unitOfWork)
    {
        _users = users;
        _roles = roles;
        _unitOfWork = unitOfWork;
    }

    [HttpGet("users")]
    public async Task<ActionResult<List<AdminUserDto>>> GetUsers(CancellationToken cancellationToken)
    {
        var users = await _users.GetAllWithRolesAsync(cancellationToken);
        return Ok(users.Select(u => new AdminUserDto(
            u.Id,
            u.Email,
            u.DisplayName,
            u.IsActive,
            u.UserRoles.Select(ur => ur.Role.Name).ToList(),
            u.CreatedAtUtc)).ToList());
    }

    [HttpGet("roles")]
    public async Task<ActionResult<List<RoleDto>>> GetRoles(CancellationToken cancellationToken)
    {
        var roles = await _roles.GetAllWithPermissionsAsync(cancellationToken);
        return Ok(roles.Select(r => new RoleDto(
            r.Id,
            r.Name,
            r.Description,
            r.RolePermissions.Select(rp => rp.Permission.Code).ToList())).ToList());
    }

    [HttpPut("users/{id:guid}/roles")]
    public async Task<ActionResult<AdminUserDto>> AssignRoles(
        Guid id,
        [FromBody] AssignUserRolesRequest request,
        CancellationToken cancellationToken)
    {
        var user = await _users.GetByIdWithRolesAsync(id, track: true, cancellationToken);
        if (user == null) return NotFound();

        var normalized = request.Roles
            .Where(r => !string.IsNullOrWhiteSpace(r))
            .Select(r => r.Trim().ToUpperInvariant())
            .Distinct()
            .ToList();
        var matchingRoles = await _roles.GetByNormalizedNamesAsync(normalized, cancellationToken);
        if (matchingRoles.Count == 0)
        {
            return BadRequest(Problem(
                title: "Invalid Roles",
                detail: "At least one valid role name is required.",
                statusCode: 400));
        }

        user.UserRoles.Clear();
        foreach (var role in matchingRoles)
        {
            user.UserRoles.Add(new UserRole { UserId = user.Id, RoleId = role.Id });
        }
        user.Role = matchingRoles[0].Name;

        await _unitOfWork.SaveChangesAsync(cancellationToken);
        return Ok(new AdminUserDto(
            user.Id,
            user.Email,
            user.DisplayName,
            user.IsActive,
            matchingRoles.Select(r => r.Name).ToList(),
            user.CreatedAtUtc));
    }
}
`;

  const queuedHostedService = `using Infrastructure.Jobs;

namespace API.Jobs;

public class QueuedHostedService : BackgroundService
{
    private readonly ChannelBackgroundJobQueue _queue;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<QueuedHostedService> _logger;

    public QueuedHostedService(
        ChannelBackgroundJobQueue queue,
        IServiceScopeFactory scopeFactory,
        ILogger<QueuedHostedService> logger)
    {
        _queue = queue;
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            Func<IServiceProvider, CancellationToken, Task> workItem;
            try
            {
                workItem = await _queue.DequeueAsync(stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }

            try
            {
                using var scope = _scopeFactory.CreateScope();
                await workItem(scope.ServiceProvider, stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                _logger.LogError(ex, "Background job failed.");
            }
        }
    }
}
`;

  const serviceExtensions = `using System.Text;
using System.Threading.RateLimiting;
using API.Auth;
using API.Jobs;
using Application.Common.Interfaces;
using Infrastructure.Auth;
using Infrastructure.Cache;
using Infrastructure.Email;
using Infrastructure.Jobs;
using Infrastructure.Persistence;
using Infrastructure.Persistence.Repositories;
using Infrastructure.Storage;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;

namespace API.Extensions;

public static class ServiceCollectionExtensions
{
    public static IServiceCollection AddGoldenPersistence(
        this IServiceCollection services,
        IConfiguration configuration,
        string defaultProvider,
        string defaultConnection)
    {
        var databaseProvider = Environment.GetEnvironmentVariable("DATABASE_PROVIDER")
            ?? configuration["Database:Provider"]
            ?? defaultProvider;
        var configuredConnection = configuration.GetConnectionString("DefaultConnection");
        var connectionString = Environment.GetEnvironmentVariable("CONNECTION_STRING")
            ?? (string.IsNullOrWhiteSpace(configuredConnection) ? defaultConnection : configuredConnection);

        services.AddDbContext<ApplicationDbContext>(options =>
        {
            if (string.Equals(databaseProvider, "SQLite", StringComparison.OrdinalIgnoreCase))
            {
                options.UseSqlite(connectionString, sqlite => sqlite.MigrationsAssembly("Infrastructure.Migrations.SQLite"));
            }
            else
            {
                options.UseNpgsql(connectionString, npgsql => npgsql.MigrationsAssembly("Infrastructure.Migrations.PostgreSQL"));
            }
        });

        services.AddScoped<IApplicationDbContext>(sp => sp.GetRequiredService<ApplicationDbContext>());
        services.AddScoped<IUnitOfWork>(sp => sp.GetRequiredService<ApplicationDbContext>());
        services.AddScoped<IProductRepository, ProductRepository>();
        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<IRoleRepository, RoleRepository>();
        services.AddScoped<IRefreshTokenRepository, RefreshTokenRepository>();
        services.AddSingleton<IPasswordHasher, BCryptPasswordHasher>();
        return services;
    }

    public static IServiceCollection AddGoldenPorts(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        // Storage port: LocalDisk (default) or S3/R2/MinIO
        var storageOptions = new StorageOptions(
            Environment.GetEnvironmentVariable("STORAGE_PROVIDER") ?? configuration["Storage:Provider"] ?? "Local",
            Environment.GetEnvironmentVariable("STORAGE_LOCAL_PATH") ?? configuration["Storage:LocalPath"] ?? string.Empty,
            Environment.GetEnvironmentVariable("STORAGE_PUBLIC_BASE_URL") ?? configuration["Storage:PublicBaseUrl"],
            Environment.GetEnvironmentVariable("STORAGE_SERVICE_URL")
                ?? Environment.GetEnvironmentVariable("STORAGE_S3_ENDPOINT")
                ?? configuration["Storage:ServiceUrl"],
            Environment.GetEnvironmentVariable("STORAGE_REGION") ?? configuration["Storage:Region"] ?? "us-east-1",
            Environment.GetEnvironmentVariable("STORAGE_BUCKET")
                ?? Environment.GetEnvironmentVariable("STORAGE_S3_BUCKET")
                ?? configuration["Storage:Bucket"]
                ?? "app-uploads",
            Environment.GetEnvironmentVariable("STORAGE_ACCESS_KEY")
                ?? Environment.GetEnvironmentVariable("STORAGE_S3_ACCESS_KEY")
                ?? configuration["Storage:AccessKey"],
            Environment.GetEnvironmentVariable("STORAGE_SECRET_KEY")
                ?? Environment.GetEnvironmentVariable("STORAGE_S3_SECRET_KEY")
                ?? configuration["Storage:SecretKey"],
            bool.TryParse(Environment.GetEnvironmentVariable("STORAGE_FORCE_PATH_STYLE") ?? configuration["Storage:ForcePathStyle"], out var fps) && fps);
        services.AddSingleton(storageOptions);
        if (string.Equals(storageOptions.Provider, "S3", StringComparison.OrdinalIgnoreCase))
        {
            services.AddHttpClient<IStorageService, S3StorageService>();
        }
        else
        {
            services.AddSingleton<IStorageService, LocalDiskStorageService>();
        }

        // Email port: Console (default), SMTP/Mailpit, or Resend
        var emailOptions = new EmailOptions(
            Environment.GetEnvironmentVariable("EMAIL_PROVIDER") ?? configuration["Email:Provider"] ?? "Console",
            Environment.GetEnvironmentVariable("EMAIL_FROM") ?? configuration["Email:FromAddress"] ?? "no-reply@example.local",
            Environment.GetEnvironmentVariable("SMTP_HOST") ?? configuration["Email:SmtpHost"],
            int.TryParse(Environment.GetEnvironmentVariable("SMTP_PORT") ?? configuration["Email:SmtpPort"], out var smtpPort) ? smtpPort : 1025,
            Environment.GetEnvironmentVariable("SMTP_USERNAME") ?? configuration["Email:SmtpUsername"],
            Environment.GetEnvironmentVariable("SMTP_PASSWORD") ?? configuration["Email:SmtpPassword"],
            bool.TryParse(Environment.GetEnvironmentVariable("SMTP_USE_SSL") ?? configuration["Email:SmtpUseSsl"], out var ssl) && ssl,
            Environment.GetEnvironmentVariable("RESEND_API_KEY") ?? configuration["Email:ResendApiKey"]);
        services.AddSingleton(emailOptions);
        if (string.Equals(emailOptions.Provider, "Smtp", StringComparison.OrdinalIgnoreCase))
        {
            services.AddSingleton<IEmailSender, SmtpEmailSender>();
        }
        else if (string.Equals(emailOptions.Provider, "Resend", StringComparison.OrdinalIgnoreCase))
        {
            services.AddHttpClient<IEmailSender, ResendEmailSender>();
        }
        else
        {
            services.AddSingleton<IEmailSender, ConsoleEmailSender>();
        }

        // Cache port: Memory (default) or Redis
        services.AddMemoryCache();
        var cacheProvider = Environment.GetEnvironmentVariable("CACHE_PROVIDER") ?? configuration["Cache:Provider"] ?? "Memory";
        var redisConnection = Environment.GetEnvironmentVariable("REDIS_CONNECTION")
            ?? Environment.GetEnvironmentVariable("REDIS_CONNECTION_STRING")
            ?? configuration["Cache:RedisConnection"];
        if (string.Equals(cacheProvider, "Redis", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(redisConnection))
        {
            services.AddStackExchangeRedisCache(options => options.Configuration = redisConnection);
            services.AddSingleton<ICacheService, RedisCacheService>();
        }
        else
        {
            services.AddSingleton<ICacheService, MemoryCacheService>();
        }

        // Background job queue port
        services.AddSingleton<ChannelBackgroundJobQueue>();
        services.AddSingleton<IBackgroundJobQueue>(sp => sp.GetRequiredService<ChannelBackgroundJobQueue>());
        services.AddHostedService<QueuedHostedService>();

        // Optional OpenTelemetry tracing
        var otelEnabled = bool.TryParse(
            Environment.GetEnvironmentVariable("OTEL_ENABLED") ?? configuration["OpenTelemetry:Enabled"],
            out var otel) && otel;
        if (otelEnabled)
        {
            services.AddOpenTelemetry()
                .ConfigureResource(r => r.AddService(configuration["OpenTelemetry:ServiceName"] ?? "template-p-api"))
                .WithTracing(tracing =>
                {
                    tracing.AddAspNetCoreInstrumentation();
                    var endpoint = Environment.GetEnvironmentVariable("OTEL_EXPORTER_OTLP_ENDPOINT");
                    if (!string.IsNullOrWhiteSpace(endpoint))
                    {
                        tracing.AddOtlpExporter(opt => opt.Endpoint = new Uri(endpoint));
                    }
                });
        }

        return services;
    }

    public static IServiceCollection AddGoldenAuthAndRateLimiting(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var jwtKey = Environment.GetEnvironmentVariable("JWT_KEY") ?? configuration["Jwt:Key"];
        if (string.IsNullOrWhiteSpace(jwtKey) || jwtKey.Length < 32)
        {
            throw new InvalidOperationException(
                "JWT_KEY is not configured or is shorter than 32 characters. Copy .env.example to .env and set JWT_KEY.");
        }

        var jwtOptions = new JwtOptions(
            jwtKey,
            Environment.GetEnvironmentVariable("JWT_ISSUER") ?? configuration["Jwt:Issuer"] ?? "template-p-api",
            Environment.GetEnvironmentVariable("JWT_AUDIENCE") ?? configuration["Jwt:Audience"] ?? "template-p-frontend",
            int.TryParse(configuration["Jwt:ExpiresMinutes"], out var expiresMinutes) ? expiresMinutes : 15,
            int.TryParse(configuration["Jwt:RefreshDays"], out var refreshDays) ? refreshDays : 7);

        services.AddSingleton(jwtOptions);
        services.AddSingleton<JwtTokenService>();
        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(options =>
            {
                options.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidIssuer = jwtOptions.Issuer,
                    ValidateAudience = true,
                    ValidAudience = jwtOptions.Audience,
                    ValidateLifetime = true,
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.Key)),
                    ClockSkew = TimeSpan.FromMinutes(1),
                };
            });
        services.AddAuthorization(options => options.AddGoldenAuthorizationPolicies());

        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddFixedWindowLimiter("auth", limiter =>
            {
                limiter.PermitLimit = 60;
                limiter.Window = TimeSpan.FromMinutes(1);
            });
        });

        return services;
    }
}
`;

  const programCs = `using API.Extensions;
using API.Middleware;
using Application.Common.Interfaces;
using Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();

var corsOrigins = (Environment.GetEnvironmentVariable("CORS_ALLOWED_ORIGINS")
        ?? string.Join(",", builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
            ?? new[] { "http://localhost:3000", "http://localhost:5173" }))
    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
builder.Services.AddCors(options =>
{
    options.AddPolicy("Frontend", policy =>
        policy.WithOrigins(corsOrigins).AllowAnyHeader().AllowAnyMethod());
});

builder.Services
    .AddGoldenPersistence(builder.Configuration, "${defaultProvider}", "${defaultConnection}")
    .AddGoldenPorts(builder.Configuration)
    .AddGoldenAuthAndRateLimiting(builder.Configuration);

var app = builder.Build();

if (args.Contains("--migrate") || args.Contains("--seed") || args.Contains("--migrate-and-run"))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    await db.Database.MigrateAsync();

    if (args.Contains("--seed"))
    {
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
        await DatabaseSeeder.SeedSampleDataAsync(db, hasher);
    }
    else
    {
        await DatabaseSeeder.EnsureRbacSeededAsync(db);
    }

    if (!args.Contains("--migrate-and-run"))
    {
        return;
    }
}

app.UseMiddleware<CorrelationIdMiddleware>();
app.UseExceptionHandler();
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.UseCors("Frontend");
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/api/health", () => Results.Ok(new { status = "Healthy", timestamp = DateTime.UtcNow }));
app.MapGet("/api/health/ready", async (ApplicationDbContext db, CancellationToken cancellationToken) =>
{
    var canConnect = await db.Database.CanConnectAsync(cancellationToken);
    return canConnect
        ? Results.Ok(new { status = "Ready" })
        : Results.Problem(title: "Database Unavailable", statusCode: 503);
});
app.MapControllers();

app.Run();

public partial class Program
{
}
`;

  const apiHttp = `@BaseUrl = http://localhost:5000

### Health check
GET {{BaseUrl}}/api/health

### Readiness check (database connectivity)
GET {{BaseUrl}}/api/health/ready

### OpenAPI JSON specification (Development)
GET {{BaseUrl}}/openapi/v1.json

### Register a user
# @name register
POST {{BaseUrl}}/api/v1/auth/register
Content-Type: application/json

{
  "email": "dev@example.local",
  "password": "DevPassword123!",
  "displayName": "Developer"
}

### Sign in (assigns @token from response)
# @name login
POST {{BaseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "dev@example.local",
  "password": "DevPassword123!"
}

@token = {{login.response.body.accessToken}}
@refreshToken = {{login.response.body.refreshToken}}

### Current profile
GET {{BaseUrl}}/api/v1/auth/me
Authorization: Bearer {{token}}

### Rotate refresh token
POST {{BaseUrl}}/api/v1/auth/refresh
Content-Type: application/json

{
  "refreshToken": "{{refreshToken}}"
}

### List products (paginated & searchable)
GET {{BaseUrl}}/api/v1/products?search=&page=1&pageSize=10
Authorization: Bearer {{token}}

### Create product
POST {{BaseUrl}}/api/v1/products
Authorization: Bearer {{token}}
Content-Type: application/json

{
  "name": "Sample Product",
  "description": "Created from API.http",
  "price": 29.99
}

### Admin: list users (requires Admin role)
GET {{BaseUrl}}/api/v1/admin/users
Authorization: Bearer {{token}}
`;

  const appsettings = {
    Logging: { LogLevel: { Default: 'Information', 'Microsoft.AspNetCore': 'Warning' } },
    AllowedHosts: '*',
    ConnectionStrings: { DefaultConnection: '' },
    Database: { Provider: defaultProvider },
    Storage: { Provider: 'Local', Bucket: 'app-uploads', Region: 'auto', ForcePathStyle: false },
    Email: { Provider: 'Console', FromAddress: 'no-reply@example.local', SmtpPort: 1025, SmtpUseSsl: false },
    Cache: { Provider: 'Memory' },
    OpenTelemetry: { Enabled: false, ServiceName: 'template-p-api' },
    Cors: { AllowedOrigins: ['http://localhost:3000', 'http://localhost:5173'] },
    Jwt: { Issuer: 'template-p-api', Audience: 'template-p-frontend', ExpiresMinutes: 15, RefreshDays: 7 },
  };

  const appsettingsDev = {
    Logging: { LogLevel: { Default: 'Debug', 'Microsoft.AspNetCore': 'Information' } },
    ConnectionStrings: { DefaultConnection: defaultConnection },
  };

  const launchSettings = {
    $schema: 'https://json.schemastore.org/launchsettings.json',
    profiles: {
      http: {
        commandName: 'Project',
        applicationUrl: 'http://localhost:5000',
        environmentVariables: { ASPNETCORE_ENVIRONMENT: 'Development' },
      },
    },
  };

  const testCsproj = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
    <IsPackable>false</IsPackable>
    <IsTestProject>true</IsTestProject>
    <OutputType>Exe</OutputType>
    <UseMicrosoftTestingPlatformRunner>true</UseMicrosoftTestingPlatformRunner>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="${NUGET_VERSIONS['Microsoft.AspNetCore.Mvc.Testing']}" />
    <PackageReference Include="xunit.v3" Version="${NUGET_VERSIONS['xunit.v3']}" />
  </ItemGroup>
  <ItemGroup>
    <ProjectReference Include="..\\..\\src\\API\\API.csproj" />
  </ItemGroup>
</Project>
`;

  const authFlowTests = `using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using Application.Admin;
using Application.Auth;
using Application.Common.Interfaces;
using Application.Products;
using Infrastructure.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace API.Tests;

public class AuthFlowTests : IClassFixture<AuthFlowTests.ApiFactory>
{
    private readonly ApiFactory _factory;

    public AuthFlowTests(ApiFactory factory)
    {
        _factory = factory;
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        db.Database.Migrate();
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
        DatabaseSeeder.SeedSampleDataAsync(db, hasher).GetAwaiter().GetResult();
    }

    [Fact]
    public async Task RegisterLoginRefreshLogoutAndProductCrudWork()
    {
        var ct = TestContext.Current.CancellationToken;
        var client = _factory.CreateClient();
        var email = $"user-{Guid.NewGuid():N}@example.com";

        var register = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email,
            password = "correct-horse-battery",
            displayName = "Test User",
        }, ct);
        Assert.Equal(HttpStatusCode.Created, register.StatusCode);
        Assert.True(register.Headers.Contains("X-Correlation-Id"));
        var registered = await register.Content.ReadFromJsonAsync<AuthResponse>(ct);
        Assert.NotNull(registered);
        Assert.False(string.IsNullOrWhiteSpace(registered!.AccessToken));
        Assert.False(string.IsNullOrWhiteSpace(registered.RefreshToken));
        Assert.Contains("User", registered.User.Roles);

        var duplicate = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email,
            password = "correct-horse-battery",
            displayName = "Test User",
        }, ct);
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);

        var refreshed = await client.PostAsJsonAsync("/api/v1/auth/refresh", new
        {
            refreshToken = registered.RefreshToken,
        }, ct);
        Assert.Equal(HttpStatusCode.OK, refreshed.StatusCode);
        var rotated = await refreshed.Content.ReadFromJsonAsync<AuthResponse>(ct);
        Assert.NotNull(rotated);
        Assert.NotEqual(registered.RefreshToken, rotated!.RefreshToken);

        // Reusing a rotated refresh token must fail and revoke active sessions.
        var reuse = await client.PostAsJsonAsync("/api/v1/auth/refresh", new
        {
            refreshToken = registered.RefreshToken,
        }, ct);
        Assert.Equal(HttpStatusCode.Unauthorized, reuse.StatusCode);

        var login = await client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            email,
            password = "correct-horse-battery",
        }, ct);
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var session = await login.Content.ReadFromJsonAsync<AuthResponse>(ct);
        Assert.NotNull(session);

        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", session!.AccessToken);

        // Regular user must get 403 on admin endpoints.
        var forbiddenAdmin = await client.GetAsync("/api/v1/admin/users", ct);
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenAdmin.StatusCode);

        // Storage upload and retrieval via LocalDiskStorageService port.
        using var uploadForm = new MultipartFormDataContent();
        var fileBytes = new ByteArrayContent(Encoding.UTF8.GetBytes("png-placeholder"));
        fileBytes.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        uploadForm.Add(fileBytes, "file", "sample.png");
        var uploadRes = await client.PostAsync("/api/v1/storage/upload", uploadForm, ct);
        Assert.Equal(HttpStatusCode.OK, uploadRes.StatusCode);
        var uploaded = await uploadRes.Content.ReadFromJsonAsync<StoredObjectResult>(ct);
        Assert.NotNull(uploaded);

        var downloadRes = await client.GetAsync(uploaded!.Url, ct);
        Assert.Equal(HttpStatusCode.OK, downloadRes.StatusCode);

        // Full Products CRUD + pagination + search.
        var create = await client.PostAsJsonAsync("/api/v1/products", new
        {
            name = "Widget Pro",
            description = "Golden base widget",
            price = 42.50m,
            imageUrl = uploaded.Url,
        }, ct);
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var created = await create.Content.ReadFromJsonAsync<ProductDto>(ct);
        Assert.NotNull(created);

        var list = await client.GetFromJsonAsync<PagedResult<ProductDto>>("/api/v1/products?search=Widget&page=1&pageSize=5", ct);
        Assert.NotNull(list);
        Assert.Contains(list!.Items, p => p.Id == created!.Id);

        var update = await client.PutAsJsonAsync($"/api/v1/products/{created!.Id}", new
        {
            name = "Widget Ultra",
            description = "Updated description",
            price = 59.00m,
            imageUrl = uploaded.Url,
        }, ct);
        Assert.Equal(HttpStatusCode.OK, update.StatusCode);
        var updated = await update.Content.ReadFromJsonAsync<ProductDto>(ct);
        Assert.Equal("Widget Ultra", updated!.Name);

        var del = await client.DeleteAsync($"/api/v1/products/{created.Id}", ct);
        Assert.Equal(HttpStatusCode.NoContent, del.StatusCode);
        var afterDel = await client.GetAsync($"/api/v1/products/{created.Id}", ct);
        Assert.Equal(HttpStatusCode.NotFound, afterDel.StatusCode);

        var logout = await client.PostAsJsonAsync("/api/v1/auth/logout", new { refreshToken = session.RefreshToken }, ct);
        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);
    }

    [Fact]
    public async Task SeededAdminCanManageRolesAndHealthResponds()
    {
        var ct = TestContext.Current.CancellationToken;
        var client = _factory.CreateClient();

        var health = await client.GetAsync("/api/health", ct);
        Assert.Equal(HttpStatusCode.OK, health.StatusCode);
        var ready = await client.GetAsync("/api/health/ready", ct);
        Assert.Equal(HttpStatusCode.OK, ready.StatusCode);

        var adminLogin = await client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            email = "admin@example.local",
            password = "AdminPassword123!",
        }, ct);
        Assert.Equal(HttpStatusCode.OK, adminLogin.StatusCode);
        var adminSession = await adminLogin.Content.ReadFromJsonAsync<AuthResponse>(ct);
        Assert.NotNull(adminSession);
        Assert.Contains("Admin", adminSession!.User.Roles);

        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", adminSession.AccessToken);

        var users = await client.GetFromJsonAsync<List<AdminUserDto>>("/api/v1/admin/users", ct);
        Assert.NotNull(users);
        Assert.NotEmpty(users!);
    }

    public sealed class ApiFactory : WebApplicationFactory<Program>
    {
        private readonly string _databasePath = Path.Combine(
            Path.GetTempPath(), $"template-p-tests-{Guid.NewGuid():N}.db");
        private readonly string _storagePath = Path.Combine(
            Path.GetTempPath(), $"template-p-uploads-{Guid.NewGuid():N}");

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            Environment.SetEnvironmentVariable("SEED_ADMIN_EMAIL", "admin@example.local");
            Environment.SetEnvironmentVariable("SEED_ADMIN_PASSWORD", "AdminPassword123!");
            builder.UseEnvironment("Testing");
            builder.UseSetting("Database:Provider", "SQLite");
            builder.UseSetting("ConnectionStrings:DefaultConnection", $"Data Source={_databasePath}");
            builder.UseSetting("Storage:LocalPath", _storagePath);
            builder.UseSetting("Jwt:Key", "test-only-jwt-key-at-least-32-characters");
            builder.UseSetting("Jwt:Issuer", "template-p-api");
            builder.UseSetting("Jwt:Audience", "template-p-frontend");
        }

        protected override void Dispose(bool disposing)
        {
            base.Dispose(disposing);
            if (disposing)
            {
                Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
                if (File.Exists(_databasePath)) File.Delete(_databasePath);
                if (Directory.Exists(_storagePath)) Directory.Delete(_storagePath, recursive: true);
            }
        }
    }
}
`;

  const solution = `Microsoft Visual Studio Solution File, Format Version 12.00
# Visual Studio Version 17
VisualStudioVersion = 17.0.31903.59
MinimumVisualStudioVersion = 10.0.40219.1
Project("{FAE04EC0-301F-11D3-BF4B-00C04F79EFBC}") = "Domain", "src\\Domain\\Domain.csproj", "{11111111-1111-1111-1111-111111111111}"
EndProject
Project("{FAE04EC0-301F-11D3-BF4B-00C04F79EFBC}") = "Application", "src\\Application\\Application.csproj", "{22222222-2222-2222-2222-222222222222}"
EndProject
Project("{FAE04EC0-301F-11D3-BF4B-00C04F79EFBC}") = "Infrastructure", "src\\Infrastructure\\Infrastructure.csproj", "{33333333-3333-3333-3333-333333333333}"
EndProject
Project("{FAE04EC0-301F-11D3-BF4B-00C04F79EFBC}") = "API", "src\\API\\API.csproj", "{44444444-4444-4444-4444-444444444444}"
EndProject
Project("{FAE04EC0-301F-11D3-BF4B-00C04F79EFBC}") = "API.Tests", "tests\\API.Tests\\API.Tests.csproj", "{55555555-5555-5555-5555-555555555555}"
EndProject
Project("{FAE04EC0-301F-11D3-BF4B-00C04F79EFBC}") = "Infrastructure.Migrations.PostgreSQL", "src\\Infrastructure.Migrations.PostgreSQL\\Infrastructure.Migrations.PostgreSQL.csproj", "{66666666-6666-6666-6666-666666666666}"
EndProject
Project("{FAE04EC0-301F-11D3-BF4B-00C04F79EFBC}") = "Infrastructure.Migrations.SQLite", "src\\Infrastructure.Migrations.SQLite\\Infrastructure.Migrations.SQLite.csproj", "{77777777-7777-7777-7777-777777777777}"
EndProject
Global
\tGlobalSection(SolutionConfigurationPlatforms) = preSolution
\t\tDebug|Any CPU = Debug|Any CPU
\t\tRelease|Any CPU = Release|Any CPU
\tEndGlobalSection
\tGlobalSection(ProjectConfigurationPlatforms) = postSolution
\t\t{11111111-1111-1111-1111-111111111111}.Debug|Any CPU.ActiveCfg = Debug|Any CPU
\t\t{11111111-1111-1111-1111-111111111111}.Debug|Any CPU.Build.0 = Debug|Any CPU
\t\t{11111111-1111-1111-1111-111111111111}.Release|Any CPU.ActiveCfg = Release|Any CPU
\t\t{11111111-1111-1111-1111-111111111111}.Release|Any CPU.Build.0 = Release|Any CPU
\t\t{22222222-2222-2222-2222-222222222222}.Debug|Any CPU.ActiveCfg = Debug|Any CPU
\t\t{22222222-2222-2222-2222-222222222222}.Debug|Any CPU.Build.0 = Debug|Any CPU
\t\t{22222222-2222-2222-2222-222222222222}.Release|Any CPU.ActiveCfg = Release|Any CPU
\t\t{22222222-2222-2222-2222-222222222222}.Release|Any CPU.Build.0 = Release|Any CPU
\t\t{33333333-3333-3333-3333-333333333333}.Debug|Any CPU.ActiveCfg = Debug|Any CPU
\t\t{33333333-3333-3333-3333-333333333333}.Debug|Any CPU.Build.0 = Debug|Any CPU
\t\t{33333333-3333-3333-3333-333333333333}.Release|Any CPU.ActiveCfg = Release|Any CPU
\t\t{33333333-3333-3333-3333-333333333333}.Release|Any CPU.Build.0 = Release|Any CPU
\t\t{44444444-4444-4444-4444-444444444444}.Debug|Any CPU.ActiveCfg = Debug|Any CPU
\t\t{44444444-4444-4444-4444-444444444444}.Debug|Any CPU.Build.0 = Debug|Any CPU
\t\t{44444444-4444-4444-4444-444444444444}.Release|Any CPU.ActiveCfg = Release|Any CPU
\t\t{44444444-4444-4444-4444-444444444444}.Release|Any CPU.Build.0 = Release|Any CPU
\t\t{55555555-5555-5555-5555-555555555555}.Debug|Any CPU.ActiveCfg = Debug|Any CPU
\t\t{55555555-5555-5555-5555-555555555555}.Debug|Any CPU.Build.0 = Debug|Any CPU
\t\t{55555555-5555-5555-5555-555555555555}.Release|Any CPU.ActiveCfg = Release|Any CPU
\t\t{55555555-5555-5555-5555-555555555555}.Release|Any CPU.Build.0 = Release|Any CPU
\t\t{66666666-6666-6666-6666-666666666666}.Debug|Any CPU.ActiveCfg = Debug|Any CPU
\t\t{66666666-6666-6666-6666-666666666666}.Debug|Any CPU.Build.0 = Debug|Any CPU
\t\t{66666666-6666-6666-6666-666666666666}.Release|Any CPU.ActiveCfg = Release|Any CPU
\t\t{66666666-6666-6666-6666-666666666666}.Release|Any CPU.Build.0 = Release|Any CPU
\t\t{77777777-7777-7777-7777-777777777777}.Debug|Any CPU.ActiveCfg = Debug|Any CPU
\t\t{77777777-7777-7777-7777-777777777777}.Debug|Any CPU.Build.0 = Debug|Any CPU
\t\t{77777777-7777-7777-7777-777777777777}.Release|Any CPU.ActiveCfg = Release|Any CPU
\t\t{77777777-7777-7777-7777-777777777777}.Release|Any CPU.Build.0 = Release|Any CPU
\tEndGlobalSection
EndGlobal
`;

  return [
    { kind: 'createFile', path: 'apps/backend/Backend.sln', content: solution },
    { kind: 'createFile', path: 'apps/backend/src/API/API.csproj', content: apiCsproj },
    { kind: 'createFile', path: 'apps/backend/src/API/Middleware/CorrelationIdMiddleware.cs', content: correlationMiddleware },
    { kind: 'createFile', path: 'apps/backend/src/API/Auth/JwtTokenService.cs', content: jwtTokenService },
    { kind: 'createFile', path: 'apps/backend/src/API/Auth/PermissionAuthorization.cs', content: permissionAuth },
    { kind: 'createFile', path: 'apps/backend/src/API/Controllers/AuthController.cs', content: authController },
    { kind: 'createFile', path: 'apps/backend/src/API/Controllers/ProductsController.cs', content: productsController },
    { kind: 'createFile', path: 'apps/backend/src/API/Controllers/StorageController.cs', content: storageController },
    { kind: 'createFile', path: 'apps/backend/src/API/Controllers/AdminController.cs', content: adminController },
    { kind: 'createFile', path: 'apps/backend/src/API/Jobs/QueuedHostedService.cs', content: queuedHostedService },
    { kind: 'createFile', path: 'apps/backend/src/API/Extensions/ServiceCollectionExtensions.cs', content: serviceExtensions },
    { kind: 'createFile', path: 'apps/backend/src/API/Program.cs', content: programCs },
    { kind: 'createFile', path: 'apps/backend/src/API/API.http', content: apiHttp },
    { kind: 'createFile', path: 'apps/backend/src/API/appsettings.json', content: JSON.stringify(appsettings, null, 2) + '\n' },
    { kind: 'createFile', path: 'apps/backend/src/API/appsettings.Development.json', content: JSON.stringify(appsettingsDev, null, 2) + '\n' },
    { kind: 'createFile', path: 'apps/backend/src/API/Properties/launchSettings.json', content: JSON.stringify(launchSettings, null, 2) + '\n' },
    { kind: 'createFile', path: 'apps/backend/tests/API.Tests/API.Tests.csproj', content: testCsproj },
    { kind: 'createFile', path: 'apps/backend/tests/API.Tests/AuthFlowTests.cs', content: authFlowTests },
    { kind: 'createFile', path: 'global.json', content: JSON.stringify({ test: { runner: 'Microsoft.Testing.Platform' } }, null, 2) + '\n' },
    { kind: 'createFile', path: 'apps/backend/global.json', content: JSON.stringify({ test: { runner: 'Microsoft.Testing.Platform' } }, null, 2) + '\n' },
  ];
}
