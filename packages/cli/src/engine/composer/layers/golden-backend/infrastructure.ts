import type { FileOperation } from '../../operations.js';
import { NUGET_VERSIONS } from '../../../../versions.js';

export function getGoldenInfrastructureOperations(): FileOperation[] {
  const infraCsproj = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\\Application\\Application.csproj" />
    <PackageReference Include="BCrypt.Net-Next" Version="${NUGET_VERSIONS['BCrypt.Net-Next']}" />
    <PackageReference Include="Microsoft.EntityFrameworkCore" Version="${NUGET_VERSIONS['Microsoft.EntityFrameworkCore']}" />
    <PackageReference Include="Microsoft.EntityFrameworkCore.Sqlite" Version="${NUGET_VERSIONS['Microsoft.EntityFrameworkCore.Sqlite']}" />
    <PackageReference Include="Microsoft.Extensions.Caching.StackExchangeRedis" Version="${NUGET_VERSIONS['Microsoft.Extensions.Caching.StackExchangeRedis']}" />
    <PackageReference Include="Npgsql.EntityFrameworkCore.PostgreSQL" Version="${NUGET_VERSIONS['Npgsql.EntityFrameworkCore.PostgreSQL']}" />
    <PackageReference Include="SQLitePCLRaw.bundle_e_sqlite3" Version="${NUGET_VERSIONS['SQLitePCLRaw.bundle_e_sqlite3']}" />
  </ItemGroup>
</Project>
`;

  const dbContext = `using Application.Common.Interfaces;
using Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence;

public class ApplicationDbContext : DbContext, IApplicationDbContext, IUnitOfWork
{
    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : base(options)
    {
    }

    public DbSet<Product> Products => Set<Product>();
    public DbSet<User> Users => Set<User>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<Permission> Permissions => Set<Permission>();
    public DbSet<UserRole> UserRoles => Set<UserRole>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    public Task<List<Product>> GetProductsAsync(CancellationToken cancellationToken = default) =>
        Products.AsNoTracking().OrderByDescending(p => p.CreatedAtUtc).ToListAsync(cancellationToken);

    public Task<Product?> GetProductByIdAsync(Guid id, CancellationToken cancellationToken = default) =>
        Products.FindAsync(new object[] { id }, cancellationToken).AsTask();

    public async Task<Product> CreateProductAsync(Product product, CancellationToken cancellationToken = default)
    {
        Products.Add(product);
        await SaveChangesAsync(cancellationToken);
        return product;
    }

    public async Task<bool> DeleteProductAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var existing = await Products.FindAsync(new object[] { id }, cancellationToken);
        if (existing == null) return false;
        Products.Remove(existing);
        await SaveChangesAsync(cancellationToken);
        return true;
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Product>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Name).IsRequired().HasMaxLength(200);
            entity.Property(e => e.Description).IsRequired().HasMaxLength(2000);
            entity.Property(e => e.Price).HasPrecision(18, 2);
            entity.Property(e => e.ImageUrl).HasMaxLength(1000);
            entity.HasIndex(e => e.CreatedAtUtc);
        });

        modelBuilder.Entity<User>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Email).IsRequired().HasMaxLength(320);
            entity.Property(e => e.NormalizedEmail).IsRequired().HasMaxLength(320);
            entity.HasIndex(e => e.NormalizedEmail).IsUnique();
            entity.Property(e => e.DisplayName).IsRequired().HasMaxLength(120);
            entity.Property(e => e.PasswordHash).IsRequired();
            entity.Property(e => e.Role).IsRequired().HasMaxLength(40);
        });

        modelBuilder.Entity<Role>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Name).IsRequired().HasMaxLength(64);
            entity.Property(e => e.NormalizedName).IsRequired().HasMaxLength(64);
            entity.HasIndex(e => e.NormalizedName).IsUnique();
            entity.Property(e => e.Description).HasMaxLength(300);
        });

        modelBuilder.Entity<Permission>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Code).IsRequired().HasMaxLength(100);
            entity.HasIndex(e => e.Code).IsUnique();
            entity.Property(e => e.Description).HasMaxLength(300);
        });

        modelBuilder.Entity<UserRole>(entity =>
        {
            entity.HasKey(e => new { e.UserId, e.RoleId });
            entity.HasOne(e => e.User).WithMany(u => u.UserRoles).HasForeignKey(e => e.UserId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(e => e.Role).WithMany(r => r.UserRoles).HasForeignKey(e => e.RoleId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<RolePermission>(entity =>
        {
            entity.HasKey(e => new { e.RoleId, e.PermissionId });
            entity.HasOne(e => e.Role).WithMany(r => r.RolePermissions).HasForeignKey(e => e.RoleId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(e => e.Permission).WithMany(p => p.RolePermissions).HasForeignKey(e => e.PermissionId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<RefreshToken>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.TokenHash).IsRequired().HasMaxLength(128);
            entity.HasIndex(e => e.TokenHash).IsUnique();
            entity.HasOne(e => e.User).WithMany(u => u.RefreshTokens).HasForeignKey(e => e.UserId).OnDelete(DeleteBehavior.Cascade);
        });
    }
}
`;

  const repositories = `using Application.Common.Interfaces;
using Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence.Repositories;

public class ProductRepository : IProductRepository
{
    private readonly ApplicationDbContext _db;

    public ProductRepository(ApplicationDbContext db)
    {
        _db = db;
    }

    public async Task<(List<Product> Items, int TotalCount)> GetPagedAsync(
        string? search,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default)
    {
        var query = _db.Products.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(p =>
                p.Name.ToLower().Contains(term) ||
                p.Description.ToLower().Contains(term));
        }

        var total = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderByDescending(p => p.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return (items, total);
    }

    public Task<Product?> GetByIdAsync(Guid id, bool track = false, CancellationToken cancellationToken = default)
    {
        var query = track ? _db.Products : _db.Products.AsNoTracking();
        return query.FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
    }

    public async Task AddAsync(Product product, CancellationToken cancellationToken = default) =>
        await _db.Products.AddAsync(product, cancellationToken);

    public void Remove(Product product) => _db.Products.Remove(product);
}

public class UserRepository : IUserRepository
{
    private readonly ApplicationDbContext _db;

    public UserRepository(ApplicationDbContext db)
    {
        _db = db;
    }

    public Task<User?> GetByNormalizedEmailWithRolesAsync(
        string normalizedEmail,
        CancellationToken cancellationToken = default) =>
        _db.Users
            .Include(u => u.UserRoles)
            .ThenInclude(ur => ur.Role)
            .ThenInclude(r => r.RolePermissions)
            .ThenInclude(rp => rp.Permission)
            .FirstOrDefaultAsync(u => u.NormalizedEmail == normalizedEmail, cancellationToken);

    public Task<User?> GetByIdWithRolesAsync(
        Guid id,
        bool track = false,
        CancellationToken cancellationToken = default)
    {
        IQueryable<User> query = track ? _db.Users : _db.Users.AsNoTracking();
        return query
            .Include(u => u.UserRoles)
            .ThenInclude(ur => ur.Role)
            .ThenInclude(r => r.RolePermissions)
            .ThenInclude(rp => rp.Permission)
            .FirstOrDefaultAsync(u => u.Id == id, cancellationToken);
    }

    public Task<List<User>> GetAllWithRolesAsync(CancellationToken cancellationToken = default) =>
        _db.Users
            .AsNoTracking()
            .Include(u => u.UserRoles)
            .ThenInclude(ur => ur.Role)
            .OrderBy(u => u.Email)
            .ToListAsync(cancellationToken);

    public async Task AddAsync(User user, CancellationToken cancellationToken = default) =>
        await _db.Users.AddAsync(user, cancellationToken);
}

public class RoleRepository : IRoleRepository
{
    private readonly ApplicationDbContext _db;

    public RoleRepository(ApplicationDbContext db)
    {
        _db = db;
    }

    public Task<List<Role>> GetAllWithPermissionsAsync(CancellationToken cancellationToken = default) =>
        _db.Roles
            .AsNoTracking()
            .Include(r => r.RolePermissions)
            .ThenInclude(rp => rp.Permission)
            .OrderBy(r => r.Name)
            .ToListAsync(cancellationToken);

    public Task<List<Role>> GetByNormalizedNamesAsync(
        IEnumerable<string> normalizedNames,
        CancellationToken cancellationToken = default)
    {
        var names = normalizedNames.ToList();
        return _db.Roles
            .Include(r => r.RolePermissions)
            .ThenInclude(rp => rp.Permission)
            .Where(r => names.Contains(r.NormalizedName))
            .ToListAsync(cancellationToken);
    }
}

public class RefreshTokenRepository : IRefreshTokenRepository
{
    private readonly ApplicationDbContext _db;

    public RefreshTokenRepository(ApplicationDbContext db)
    {
        _db = db;
    }

    public Task<RefreshToken?> GetByTokenHashAsync(string tokenHash, CancellationToken cancellationToken = default) =>
        _db.RefreshTokens.FirstOrDefaultAsync(t => t.TokenHash == tokenHash, cancellationToken);

    public async Task AddAsync(RefreshToken refreshToken, CancellationToken cancellationToken = default) =>
        await _db.RefreshTokens.AddAsync(refreshToken, cancellationToken);

    public async Task RevokeActiveForUserAsync(
        Guid userId,
        DateTime revokedAtUtc,
        CancellationToken cancellationToken = default)
    {
        var active = await _db.RefreshTokens
            .Where(t => t.UserId == userId && t.RevokedAtUtc == null)
            .ToListAsync(cancellationToken);
        foreach (var token in active)
        {
            token.RevokedAtUtc = revokedAtUtc;
        }
    }
}
`;

  const passwordHasher = `using Application.Common.Interfaces;

namespace Infrastructure.Auth;

public class BCryptPasswordHasher : IPasswordHasher
{
    public string Hash(string password) => BCrypt.Net.BCrypt.HashPassword(password, workFactor: 12);

    public bool Verify(string password, string passwordHash) => BCrypt.Net.BCrypt.Verify(password, passwordHash);
}
`;

  const localStorage = `using Application.Common.Interfaces;

namespace Infrastructure.Storage;

public sealed record StorageOptions(
    string Provider,
    string LocalPath,
    string? PublicBaseUrl,
    string? ServiceUrl,
    string Region,
    string Bucket,
    string? AccessKey,
    string? SecretKey,
    bool ForcePathStyle);

public class LocalDiskStorageService : IStorageService
{
    private readonly string _rootPath;
    private readonly string _publicBaseUrl;

    public LocalDiskStorageService(StorageOptions options)
    {
        _rootPath = Path.GetFullPath(
            string.IsNullOrWhiteSpace(options.LocalPath)
                ? Path.Combine(AppContext.BaseDirectory, "uploads")
                : options.LocalPath);
        _publicBaseUrl = string.IsNullOrWhiteSpace(options.PublicBaseUrl)
            ? "/api/v1/storage"
            : options.PublicBaseUrl.TrimEnd('/');
        Directory.CreateDirectory(_rootPath);
    }

    public async Task<StoredObjectResult> UploadAsync(
        string key,
        Stream content,
        string contentType,
        CancellationToken cancellationToken = default)
    {
        var safePath = ResolveSafePath(key);
        Directory.CreateDirectory(Path.GetDirectoryName(safePath)!);
        await using var fs = new FileStream(safePath, FileMode.Create, FileAccess.Write, FileShare.None);
        await content.CopyToAsync(fs, cancellationToken);
        var normalizedKey = NormalizeKey(key);
        return new StoredObjectResult(normalizedKey, GetPublicUrl(normalizedKey), fs.Length, contentType);
    }

    public Task<StoredObjectStream?> OpenReadAsync(string key, CancellationToken cancellationToken = default)
    {
        var safePath = ResolveSafePath(key);
        if (!File.Exists(safePath))
        {
            return Task.FromResult<StoredObjectStream?>(null);
        }
        Stream stream = new FileStream(safePath, FileMode.Open, FileAccess.Read, FileShare.Read);
        var contentType = GuessContentType(safePath);
        return Task.FromResult<StoredObjectStream?>(new StoredObjectStream(stream, contentType, Path.GetFileName(safePath)));
    }

    public Task DeleteAsync(string key, CancellationToken cancellationToken = default)
    {
        var safePath = ResolveSafePath(key);
        if (File.Exists(safePath))
        {
            File.Delete(safePath);
        }
        return Task.CompletedTask;
    }

    public string GetPublicUrl(string key) => $"{_publicBaseUrl}/{NormalizeKey(key)}";

    private string ResolveSafePath(string key)
    {
        var normalized = NormalizeKey(key).Replace('/', Path.DirectorySeparatorChar);
        var full = Path.GetFullPath(Path.Combine(_rootPath, normalized));
        if (!full.StartsWith(_rootPath + Path.DirectorySeparatorChar, StringComparison.Ordinal))
        {
            throw new InvalidOperationException("Storage key escapes root directory.");
        }
        return full;
    }

    private static string NormalizeKey(string key)
    {
        var cleaned = key.Replace('\\\\', '/').TrimStart('/');
        if (string.IsNullOrWhiteSpace(cleaned) || cleaned.Contains("..", StringComparison.Ordinal))
        {
            throw new InvalidOperationException("Invalid storage key.");
        }
        return cleaned;
    }

    private static string GuessContentType(string filePath) => Path.GetExtension(filePath).ToLowerInvariant() switch
    {
        ".png" => "image/png",
        ".jpg" or ".jpeg" => "image/jpeg",
        ".webp" => "image/webp",
        ".gif" => "image/gif",
        ".svg" => "image/svg+xml",
        ".pdf" => "application/pdf",
        _ => "application/octet-stream",
    };
}
`;

  const s3Storage = `using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using Application.Common.Interfaces;

namespace Infrastructure.Storage;

/// <summary>
/// Dependency-free AWS SigV4 storage adapter compatible with AWS S3,
/// Cloudflare R2, and MinIO.
/// </summary>
public class S3StorageService : IStorageService
{
    private readonly HttpClient _http;
    private readonly StorageOptions _options;

    public S3StorageService(HttpClient http, StorageOptions options)
    {
        _http = http;
        _options = options;
    }

    public async Task<StoredObjectResult> UploadAsync(
        string key,
        Stream content,
        string contentType,
        CancellationToken cancellationToken = default)
    {
        using var ms = new MemoryStream();
        await content.CopyToAsync(ms, cancellationToken);
        var bytes = ms.ToArray();

        using var req = CreateSignedRequest(HttpMethod.Put, key, bytes, contentType);
        using var res = await _http.SendAsync(req, cancellationToken);
        res.EnsureSuccessStatusCode();

        return new StoredObjectResult(key, GetPublicUrl(key), bytes.LongLength, contentType);
    }

    public async Task<StoredObjectStream?> OpenReadAsync(string key, CancellationToken cancellationToken = default)
    {
        using var req = CreateSignedRequest(HttpMethod.Get, key, Array.Empty<byte>(), null);
        var res = await _http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        if (res.StatusCode == HttpStatusCode.NotFound)
        {
            res.Dispose();
            return null;
        }
        res.EnsureSuccessStatusCode();
        var stream = await res.Content.ReadAsStreamAsync(cancellationToken);
        var contentType = res.Content.Headers.ContentType?.MediaType ?? "application/octet-stream";
        return new StoredObjectStream(stream, contentType, Path.GetFileName(key));
    }

    public async Task DeleteAsync(string key, CancellationToken cancellationToken = default)
    {
        using var req = CreateSignedRequest(HttpMethod.Delete, key, Array.Empty<byte>(), null);
        using var res = await _http.SendAsync(req, cancellationToken);
        if (res.StatusCode != HttpStatusCode.NotFound)
        {
            res.EnsureSuccessStatusCode();
        }
    }

    public string GetPublicUrl(string key)
    {
        if (!string.IsNullOrWhiteSpace(_options.PublicBaseUrl))
        {
            return $"{_options.PublicBaseUrl.TrimEnd('/')}/{key.TrimStart('/')}";
        }
        return BuildObjectUri(key).ToString();
    }

    private Uri BuildObjectUri(string key)
    {
        var cleanKey = string.Join('/', key.TrimStart('/').Split('/').Select(Uri.EscapeDataString));
        if (!string.IsNullOrWhiteSpace(_options.ServiceUrl))
        {
            var baseUrl = _options.ServiceUrl.TrimEnd('/');
            return _options.ForcePathStyle
                ? new Uri($"{baseUrl}/{_options.Bucket}/{cleanKey}")
                : new Uri($"{baseUrl}/{cleanKey}");
        }
        var region = string.IsNullOrWhiteSpace(_options.Region) ? "us-east-1" : _options.Region;
        return new Uri($"https://{_options.Bucket}.s3.{region}.amazonaws.com/{cleanKey}");
    }

    private HttpRequestMessage CreateSignedRequest(
        HttpMethod method,
        string key,
        byte[] payload,
        string? contentType)
    {
        var uri = BuildObjectUri(key);
        var now = DateTime.UtcNow;
        var amzDate = now.ToString("yyyyMMdd'T'HHmmss'Z'");
        var dateStamp = now.ToString("yyyyMMdd");
        var region = string.IsNullOrWhiteSpace(_options.Region) ? "auto" : _options.Region;
        var payloadHash = Sha256Hex(payload);

        var req = new HttpRequestMessage(method, uri);
        if (payload.Length > 0 || method == HttpMethod.Put)
        {
            req.Content = new ByteArrayContent(payload);
            if (!string.IsNullOrWhiteSpace(contentType))
            {
                req.Content.Headers.ContentType = new MediaTypeHeaderValue(contentType);
            }
        }

        req.Headers.Host = uri.IsDefaultPort ? uri.Host : $"{uri.Host}:{uri.Port}";
        req.Headers.Add("x-amz-date", amzDate);
        req.Headers.Add("x-amz-content-sha256", payloadHash);

        var canonicalHeaders = $"host:{req.Headers.Host}\\nx-amz-content-sha256:{payloadHash}\\nx-amz-date:{amzDate}\\n";
        const string signedHeaders = "host;x-amz-content-sha256;x-amz-date";
        var canonicalRequest = $"{method.Method}\\n{uri.AbsolutePath}\\n\\n{canonicalHeaders}\\n{signedHeaders}\\n{payloadHash}";
        var credentialScope = $"{dateStamp}/{region}/s3/aws4_request";
        var stringToSign = $"AWS4-HMAC-SHA256\\n{amzDate}\\n{credentialScope}\\n{Sha256Hex(Encoding.UTF8.GetBytes(canonicalRequest))}";

        var signingKey = GetSignatureKey(_options.SecretKey ?? string.Empty, dateStamp, region, "s3");
        var signature = Convert.ToHexStringLower(HmacSha256(signingKey, stringToSign));
        var auth = $"AWS4-HMAC-SHA256 Credential={_options.AccessKey}/{credentialScope}, SignedHeaders={signedHeaders}, Signature={signature}";
        req.Headers.TryAddWithoutValidation("Authorization", auth);
        return req;
    }

    private static string Sha256Hex(byte[] data) => Convert.ToHexStringLower(SHA256.HashData(data));

    private static byte[] HmacSha256(byte[] key, string data)
    {
        using var hmac = new HMACSHA256(key);
        return hmac.ComputeHash(Encoding.UTF8.GetBytes(data));
    }

    private static byte[] GetSignatureKey(string secretKey, string dateStamp, string region, string service)
    {
        var kDate = HmacSha256(Encoding.UTF8.GetBytes("AWS4" + secretKey), dateStamp);
        var kRegion = HmacSha256(kDate, region);
        var kService = HmacSha256(kRegion, service);
        return HmacSha256(kService, "aws4_request");
    }
}
`;

  const emailSenders = `using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Net.Mail;
using Application.Common.Interfaces;
using Microsoft.Extensions.Logging;

namespace Infrastructure.Email;

public sealed record EmailOptions(
    string Provider,
    string FromAddress,
    string? SmtpHost,
    int SmtpPort,
    string? SmtpUsername,
    string? SmtpPassword,
    bool SmtpUseSsl,
    string? ResendApiKey);

public class ConsoleEmailSender : IEmailSender
{
    private readonly ILogger<ConsoleEmailSender> _logger;

    public ConsoleEmailSender(ILogger<ConsoleEmailSender> logger)
    {
        _logger = logger;
    }

    public Task SendAsync(string toEmail, string subject, string htmlBody, CancellationToken cancellationToken = default)
    {
        _logger.LogInformation("Email queued [Console] To={To} Subject={Subject}", toEmail, subject);
        return Task.CompletedTask;
    }
}

public class SmtpEmailSender : IEmailSender
{
    private readonly EmailOptions _options;

    public SmtpEmailSender(EmailOptions options)
    {
        _options = options;
    }

    public async Task SendAsync(string toEmail, string subject, string htmlBody, CancellationToken cancellationToken = default)
    {
        using var message = new MailMessage(_options.FromAddress, toEmail, subject, htmlBody) { IsBodyHtml = true };
        using var client = new SmtpClient(_options.SmtpHost ?? "localhost", _options.SmtpPort)
        {
            EnableSsl = _options.SmtpUseSsl,
        };
        if (!string.IsNullOrWhiteSpace(_options.SmtpUsername))
        {
            client.Credentials = new NetworkCredential(_options.SmtpUsername, _options.SmtpPassword);
        }
        await client.SendMailAsync(message, cancellationToken);
    }
}

public class ResendEmailSender : IEmailSender
{
    private readonly HttpClient _http;
    private readonly EmailOptions _options;

    public ResendEmailSender(HttpClient http, EmailOptions options)
    {
        _http = http;
        _options = options;
    }

    public async Task SendAsync(string toEmail, string subject, string htmlBody, CancellationToken cancellationToken = default)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, "https://api.resend.com/emails");
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.ResendApiKey);
        req.Content = JsonContent.Create(new
        {
            from = _options.FromAddress,
            to = new[] { toEmail },
            subject,
            html = htmlBody,
        });
        using var res = await _http.SendAsync(req, cancellationToken);
        res.EnsureSuccessStatusCode();
    }
}
`;

  const cacheServices = `using System.Text.Json;
using Application.Common.Interfaces;
using Microsoft.Extensions.Caching.Distributed;
using Microsoft.Extensions.Caching.Memory;

namespace Infrastructure.Cache;

public class MemoryCacheService : ICacheService
{
    private readonly IMemoryCache _cache;

    public MemoryCacheService(IMemoryCache cache)
    {
        _cache = cache;
    }

    public Task<T?> GetAsync<T>(string key, CancellationToken cancellationToken = default)
    {
        _cache.TryGetValue(key, out T? value);
        return Task.FromResult(value);
    }

    public Task SetAsync<T>(string key, T value, TimeSpan ttl, CancellationToken cancellationToken = default)
    {
        _cache.Set(key, value, ttl);
        return Task.CompletedTask;
    }

    public Task RemoveAsync(string key, CancellationToken cancellationToken = default)
    {
        _cache.Remove(key);
        return Task.CompletedTask;
    }
}

public class RedisCacheService : ICacheService
{
    private readonly IDistributedCache _cache;

    public RedisCacheService(IDistributedCache cache)
    {
        _cache = cache;
    }

    public async Task<T?> GetAsync<T>(string key, CancellationToken cancellationToken = default)
    {
        var raw = await _cache.GetStringAsync(key, cancellationToken);
        return string.IsNullOrWhiteSpace(raw) ? default : JsonSerializer.Deserialize<T>(raw);
    }

    public Task SetAsync<T>(string key, T value, TimeSpan ttl, CancellationToken cancellationToken = default)
    {
        var raw = JsonSerializer.Serialize(value);
        return _cache.SetStringAsync(
            key,
            raw,
            new DistributedCacheEntryOptions { AbsoluteExpirationRelativeToNow = ttl },
            cancellationToken);
    }

    public Task RemoveAsync(string key, CancellationToken cancellationToken = default) =>
        _cache.RemoveAsync(key, cancellationToken);
}
`;

  const jobQueue = `using System.Threading.Channels;
using Application.Common.Interfaces;

namespace Infrastructure.Jobs;

public class ChannelBackgroundJobQueue : IBackgroundJobQueue
{
    private readonly Channel<Func<IServiceProvider, CancellationToken, Task>> _queue =
        Channel.CreateBounded<Func<IServiceProvider, CancellationToken, Task>>(
            new BoundedChannelOptions(256) { FullMode = BoundedChannelFullMode.Wait });

    public ValueTask EnqueueAsync(
        Func<IServiceProvider, CancellationToken, Task> workItem,
        CancellationToken cancellationToken = default) =>
        _queue.Writer.WriteAsync(workItem, cancellationToken);

    public ValueTask<Func<IServiceProvider, CancellationToken, Task>> DequeueAsync(
        CancellationToken cancellationToken) =>
        _queue.Reader.ReadAsync(cancellationToken);
}
`;

  const seeder = `using Application.Common.Interfaces;
using Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence;

public static class DatabaseSeeder
{
    public static readonly string[] AllPermissions =
    [
        "products.read",
        "products.write",
        "products.delete",
        "storage.upload",
        "users.read",
        "users.manage",
    ];

    public static async Task EnsureRbacSeededAsync(ApplicationDbContext db, CancellationToken cancellationToken = default)
    {
        var existingPermissions = await db.Permissions.ToDictionaryAsync(p => p.Code, cancellationToken);
        foreach (var code in AllPermissions)
        {
            if (!existingPermissions.ContainsKey(code))
            {
                var permission = new Permission { Code = code, Description = $"Permission for {code}" };
                db.Permissions.Add(permission);
                existingPermissions[code] = permission;
            }
        }

        var adminRole = await db.Roles
            .Include(r => r.RolePermissions)
            .FirstOrDefaultAsync(r => r.NormalizedName == "ADMIN", cancellationToken);
        if (adminRole == null)
        {
            adminRole = new Role { Name = "Admin", NormalizedName = "ADMIN", Description = "Full system access" };
            db.Roles.Add(adminRole);
        }

        var userRole = await db.Roles
            .Include(r => r.RolePermissions)
            .FirstOrDefaultAsync(r => r.NormalizedName == "USER", cancellationToken);
        if (userRole == null)
        {
            userRole = new Role { Name = "User", NormalizedName = "USER", Description = "Standard authenticated user" };
            db.Roles.Add(userRole);
        }

        await db.SaveChangesAsync(cancellationToken);

        foreach (var perm in existingPermissions.Values)
        {
            if (!adminRole.RolePermissions.Any(rp => rp.PermissionId == perm.Id))
            {
                db.RolePermissions.Add(new RolePermission { RoleId = adminRole.Id, PermissionId = perm.Id });
            }
        }

        string[] userPerms = ["products.read", "products.write", "products.delete", "storage.upload"];
        foreach (var code in userPerms)
        {
            var perm = existingPermissions[code];
            if (!userRole.RolePermissions.Any(rp => rp.PermissionId == perm.Id))
            {
                db.RolePermissions.Add(new RolePermission { RoleId = userRole.Id, PermissionId = perm.Id });
            }
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    public static async Task SeedSampleDataAsync(
        ApplicationDbContext db,
        IPasswordHasher hasher,
        CancellationToken cancellationToken = default)
    {
        await EnsureRbacSeededAsync(db, cancellationToken);

        if (!await db.Products.AnyAsync(cancellationToken))
        {
            db.Products.Add(new Product
            {
                Name = "Sample Product",
                Description = "Seeded by Template-P",
                Price = 149.99m,
            });
        }

        var adminEmail = Environment.GetEnvironmentVariable("SEED_ADMIN_EMAIL");
        var adminPassword = Environment.GetEnvironmentVariable("SEED_ADMIN_PASSWORD");
        if (!string.IsNullOrWhiteSpace(adminEmail) && !string.IsNullOrWhiteSpace(adminPassword))
        {
            if (adminPassword.Length < 8)
            {
                throw new InvalidOperationException("SEED_ADMIN_PASSWORD must be at least 8 characters.");
            }
            var normalized = adminEmail.Trim().ToLowerInvariant();
            if (!await db.Users.AnyAsync(u => u.NormalizedEmail == normalized, cancellationToken))
            {
                var adminRole = await db.Roles.FirstAsync(r => r.NormalizedName == "ADMIN", cancellationToken);
                var admin = new User
                {
                    Email = adminEmail.Trim(),
                    NormalizedEmail = normalized,
                    DisplayName = "Admin",
                    PasswordHash = hasher.Hash(adminPassword),
                    Role = "Admin",
                };
                db.Users.Add(admin);
                db.UserRoles.Add(new UserRole { User = admin, RoleId = adminRole.Id });
            }
        }

        await db.SaveChangesAsync(cancellationToken);
    }
}
`;

  return [
    { kind: 'createFile', path: 'apps/backend/src/Infrastructure/Infrastructure.csproj', content: infraCsproj },
    { kind: 'createFile', path: 'apps/backend/src/Infrastructure/Persistence/ApplicationDbContext.cs', content: dbContext },
    { kind: 'createFile', path: 'apps/backend/src/Infrastructure/Persistence/Repositories/Repositories.cs', content: repositories },
    { kind: 'createFile', path: 'apps/backend/src/Infrastructure/Persistence/DatabaseSeeder.cs', content: seeder },
    { kind: 'createFile', path: 'apps/backend/src/Infrastructure/Auth/BCryptPasswordHasher.cs', content: passwordHasher },
    { kind: 'createFile', path: 'apps/backend/src/Infrastructure/Storage/LocalDiskStorageService.cs', content: localStorage },
    { kind: 'createFile', path: 'apps/backend/src/Infrastructure/Storage/S3StorageService.cs', content: s3Storage },
    { kind: 'createFile', path: 'apps/backend/src/Infrastructure/Email/EmailSenders.cs', content: emailSenders },
    { kind: 'createFile', path: 'apps/backend/src/Infrastructure/Cache/CacheServices.cs', content: cacheServices },
    { kind: 'createFile', path: 'apps/backend/src/Infrastructure/Jobs/ChannelBackgroundJobQueue.cs', content: jobQueue },
  ];
}
