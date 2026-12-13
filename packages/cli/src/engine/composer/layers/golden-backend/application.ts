import type { FileOperation } from '../../operations.js';

export function getGoldenApplicationOperations(): FileOperation[] {
  const appCsproj = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\\Domain\\Domain.csproj" />
  </ItemGroup>
</Project>
`;

  const authDtos = `namespace Application.Auth;

public record RegisterRequest(string Email, string Password, string DisplayName);
public record LoginRequest(string Email, string Password);
public record RefreshTokenRequest(string RefreshToken);
public record LogoutRequest(string RefreshToken);
public record UpdateProfileRequest(string DisplayName);
public record ChangePasswordRequest(string CurrentPassword, string NewPassword);

public record AuthUserDto(
    Guid Id,
    string Email,
    string DisplayName,
    string Role,
    IReadOnlyList<string> Roles,
    IReadOnlyList<string> Permissions);

public record AuthResponse(
    string AccessToken,
    string RefreshToken,
    DateTime ExpiresAtUtc,
    AuthUserDto User);
`;

  const productDto = `namespace Application.Products;

public record ProductDto(
    Guid Id,
    string Name,
    string Description,
    decimal Price,
    string? ImageUrl,
    DateTime CreatedAtUtc,
    DateTime? UpdatedAtUtc);

public record CreateProductRequest(string Name, string Description, decimal Price, string? ImageUrl = null);
public record UpdateProductRequest(string Name, string Description, decimal Price, string? ImageUrl = null);

public record PagedResult<T>(
    IReadOnlyList<T> Items,
    int Page,
    int PageSize,
    int TotalCount,
    int TotalPages);
`;

  const adminDtos = `namespace Application.Admin;

public record AdminUserDto(
    Guid Id,
    string Email,
    string DisplayName,
    bool IsActive,
    IReadOnlyList<string> Roles,
    DateTime CreatedAtUtc);

public record RoleDto(
    Guid Id,
    string Name,
    string Description,
    IReadOnlyList<string> Permissions);

public record AssignUserRolesRequest(IReadOnlyList<string> Roles);
`;

  const repositories = `using Domain.Entities;

namespace Application.Common.Interfaces;

public interface IApplicationDbContext
{
    Task<List<Product>> GetProductsAsync(CancellationToken cancellationToken = default);
    Task<Product?> GetProductByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<Product> CreateProductAsync(Product product, CancellationToken cancellationToken = default);
    Task<bool> DeleteProductAsync(Guid id, CancellationToken cancellationToken = default);
}

public interface IProductRepository
{
    Task<(List<Product> Items, int TotalCount)> GetPagedAsync(
        string? search,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default);
    Task<Product?> GetByIdAsync(Guid id, bool track = false, CancellationToken cancellationToken = default);
    Task AddAsync(Product product, CancellationToken cancellationToken = default);
    void Remove(Product product);
}

public interface IUserRepository
{
    Task<User?> GetByNormalizedEmailWithRolesAsync(
        string normalizedEmail,
        CancellationToken cancellationToken = default);
    Task<User?> GetByIdWithRolesAsync(Guid id, bool track = false, CancellationToken cancellationToken = default);
    Task<List<User>> GetAllWithRolesAsync(CancellationToken cancellationToken = default);
    Task AddAsync(User user, CancellationToken cancellationToken = default);
}

public interface IRoleRepository
{
    Task<List<Role>> GetAllWithPermissionsAsync(CancellationToken cancellationToken = default);
    Task<List<Role>> GetByNormalizedNamesAsync(
        IEnumerable<string> normalizedNames,
        CancellationToken cancellationToken = default);
}

public interface IRefreshTokenRepository
{
    Task<RefreshToken?> GetByTokenHashAsync(string tokenHash, CancellationToken cancellationToken = default);
    Task AddAsync(RefreshToken refreshToken, CancellationToken cancellationToken = default);
    Task RevokeActiveForUserAsync(Guid userId, DateTime revokedAtUtc, CancellationToken cancellationToken = default);
}

public interface IUnitOfWork
{
    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}

public interface IPasswordHasher
{
    string Hash(string password);
    bool Verify(string password, string passwordHash);
}
`;

  const ports = `namespace Application.Common.Interfaces;

public record StoredObjectResult(string Key, string Url, long SizeBytes, string ContentType);
public record StoredObjectStream(Stream Content, string ContentType, string FileName);

/// <summary>
/// Object storage port isolating Domain/Application from LocalDisk, AWS S3,
/// Cloudflare R2, or MinIO adapters.
/// </summary>
public interface IStorageService
{
    Task<StoredObjectResult> UploadAsync(
        string key,
        Stream content,
        string contentType,
        CancellationToken cancellationToken = default);
    Task<StoredObjectStream?> OpenReadAsync(string key, CancellationToken cancellationToken = default);
    Task DeleteAsync(string key, CancellationToken cancellationToken = default);
    string GetPublicUrl(string key);
}

/// <summary>
/// Email delivery port supporting Console (dev), SMTP/Mailpit, and Resend adapters.
/// </summary>
public interface IEmailSender
{
    Task SendAsync(
        string toEmail,
        string subject,
        string htmlBody,
        CancellationToken cancellationToken = default);
}

/// <summary>
/// Cache port supporting MemoryCache (default) and Redis adapters.
/// </summary>
public interface ICacheService
{
    Task<T?> GetAsync<T>(string key, CancellationToken cancellationToken = default);
    Task SetAsync<T>(string key, T value, TimeSpan ttl, CancellationToken cancellationToken = default);
    Task RemoveAsync(string key, CancellationToken cancellationToken = default);
}

/// <summary>
/// Asynchronous background job queue port backed by System.Threading.Channels.
/// </summary>
public interface IBackgroundJobQueue
{
    ValueTask EnqueueAsync(
        Func<IServiceProvider, CancellationToken, Task> workItem,
        CancellationToken cancellationToken = default);
}
`;

  return [
    { kind: 'createFile', path: 'apps/backend/src/Application/Application.csproj', content: appCsproj },
    { kind: 'createFile', path: 'apps/backend/src/Application/Auth/AuthDtos.cs', content: authDtos },
    { kind: 'createFile', path: 'apps/backend/src/Application/Products/ProductDto.cs', content: productDto },
    { kind: 'createFile', path: 'apps/backend/src/Application/Admin/AdminDtos.cs', content: adminDtos },
    { kind: 'createFile', path: 'apps/backend/src/Application/Common/Interfaces/Repositories.cs', content: repositories },
    { kind: 'createFile', path: 'apps/backend/src/Application/Common/Interfaces/Ports.cs', content: ports },
  ];
}
