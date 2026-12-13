import type { FileOperation } from '../operations.js';
import { NUGET_VERSIONS } from '../../../versions.js';
import { getGoldenMigrationOperations } from './golden-migrations.js';
import { getDotnetCleanSharedOperations } from './dotnet-clean.js';

/**
 * Complete-base backend for the golden .NET Clean presets.
 *
 * Runs after dotnet-clean + the EF provider layer and overwrites the
 * minimal slice with a real base: EF Core persistence (PostgreSQL or
 * SQLite), an initial migration, seed, JWT auth with BCrypt password
 * hashing, repository/unit-of-work boundaries, health endpoints, and a
 * backend integration-test project. Experimental presets never see this
 * layer, so their output is unchanged.
 */
export function getGoldenBackendOperations(
  database: 'postgresql' | 'sqlite',
): FileOperation[] {
  const defaultProvider = database === 'postgresql' ? 'PostgreSQL' : 'SQLite';
  const defaultConnection =
    database === 'postgresql'
      ? 'Host=localhost;Port=5432;Database=appdb;Username=postgres;Password=change-me'
      : 'Data Source=app.db';

  const userEntity = `namespace Domain.Entities;

public class User
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Email { get; set; } = string.Empty;
    public string NormalizedEmail { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string Role { get; set; } = "User";
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}
`;

  const authDtos = `namespace Application.Auth;

public record RegisterRequest(string Email, string Password, string DisplayName);
public record LoginRequest(string Email, string Password);
public record AuthUserDto(Guid Id, string Email, string DisplayName, string Role);
public record AuthResponse(string AccessToken, DateTime ExpiresAtUtc, AuthUserDto User);
`;

  const repositoryInterfaces = `using Domain.Entities;

namespace Application.Common.Interfaces;

public interface IProductRepository
{
    Task<List<Product>> GetAllAsync(CancellationToken cancellationToken = default);
    Task<Product?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task AddAsync(Product product, CancellationToken cancellationToken = default);
}

public interface IUserRepository
{
    Task<User?> GetByNormalizedEmailAsync(string normalizedEmail, CancellationToken cancellationToken = default);
    Task<User?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task AddAsync(User user, CancellationToken cancellationToken = default);
}

/// <summary>
/// Unit of work boundary. Repositories stage changes on the scoped
/// DbContext; controllers/services commit exactly once through here.
/// </summary>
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

    public async Task<List<Product>> GetProductsAsync(CancellationToken cancellationToken = default)
    {
        return await Products.AsNoTracking().OrderByDescending(p => p.CreatedAtUtc).ToListAsync(cancellationToken);
    }

    public async Task<Product?> GetProductByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return await Products.FindAsync(new object[] { id }, cancellationToken);
    }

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

    public Task<List<Product>> GetAllAsync(CancellationToken cancellationToken = default)
    {
        return _db.Products.AsNoTracking()
            .OrderByDescending(p => p.CreatedAtUtc)
            .ToListAsync(cancellationToken);
    }

    public Task<Product?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return _db.Products.AsNoTracking().FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
    }

    public async Task AddAsync(Product product, CancellationToken cancellationToken = default)
    {
        await _db.Products.AddAsync(product, cancellationToken);
    }
}

public class UserRepository : IUserRepository
{
    private readonly ApplicationDbContext _db;

    public UserRepository(ApplicationDbContext db)
    {
        _db = db;
    }

    public Task<User?> GetByNormalizedEmailAsync(
        string normalizedEmail,
        CancellationToken cancellationToken = default)
    {
        return _db.Users.FirstOrDefaultAsync(u => u.NormalizedEmail == normalizedEmail, cancellationToken);
    }

    public Task<User?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, cancellationToken);
    }

    public async Task AddAsync(User user, CancellationToken cancellationToken = default)
    {
        await _db.Users.AddAsync(user, cancellationToken);
    }
}
`;

  const passwordHasher = `using Application.Common.Interfaces;

namespace Infrastructure.Auth;

public class BCryptPasswordHasher : IPasswordHasher
{
    public string Hash(string password)
    {
        return BCrypt.Net.BCrypt.HashPassword(password, workFactor: 12);
    }

    public bool Verify(string password, string passwordHash)
    {
        return BCrypt.Net.BCrypt.Verify(password, passwordHash);
    }
}
`;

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
    <PackageReference Include="Npgsql.EntityFrameworkCore.PostgreSQL" Version="${NUGET_VERSIONS['Npgsql.EntityFrameworkCore.PostgreSQL']}" />
    <PackageReference Include="SQLitePCLRaw.bundle_e_sqlite3" Version="${NUGET_VERSIONS['SQLitePCLRaw.bundle_e_sqlite3']}" />
  </ItemGroup>
</Project>
`;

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
  </ItemGroup>
</Project>
`;

  const jwtTokenService = `using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Domain.Entities;
using Microsoft.IdentityModel.Tokens;

namespace API.Auth;

public sealed record JwtOptions(string Key, string Issuer, string Audience, int ExpiresMinutes);

public class JwtTokenService
{
    private readonly JwtOptions _options;

    public JwtTokenService(JwtOptions options)
    {
        _options = options;
    }

    public (string Token, DateTime ExpiresAtUtc) CreateAccessToken(User user)
    {
        var expiresAtUtc = DateTime.UtcNow.AddMinutes(_options.ExpiresMinutes);
        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new Claim(JwtRegisteredClaimNames.Email, user.Email),
            new Claim(JwtRegisteredClaimNames.Name, user.DisplayName),
            new Claim(ClaimTypes.Role, user.Role),
            new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
        };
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
}
`;

  const authController = `using System.Security.Claims;
using API.Auth;
using Application.Auth;
using Application.Common.Interfaces;
using Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace API.Controllers;

[ApiController]
[Route("api/v1/auth")]
public class AuthController : ControllerBase
{
    private readonly IUserRepository _users;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IPasswordHasher _passwordHasher;
    private readonly JwtTokenService _tokens;

    public AuthController(
        IUserRepository users,
        IUnitOfWork unitOfWork,
        IPasswordHasher passwordHasher,
        JwtTokenService tokens)
    {
        _users = users;
        _unitOfWork = unitOfWork;
        _passwordHasher = passwordHasher;
        _tokens = tokens;
    }

    [HttpPost("register")]
    public async Task<ActionResult<AuthResponse>> Register(
        [FromBody] RegisterRequest request,
        CancellationToken cancellationToken)
    {
        var email = NormalizeEmail(request.Email);
        if (!IsValidEmail(email) || request.Password.Length < 8 ||
            string.IsNullOrWhiteSpace(request.DisplayName))
        {
            return BadRequest(Problem(
                title: "Validation Error",
                detail: "A valid email, a display name, and a password of at least 8 characters are required.",
                statusCode: 400));
        }

        if (await _users.GetByNormalizedEmailAsync(email, cancellationToken) != null)
        {
            return Conflict(Problem(
                title: "Email Already Registered",
                detail: "An account with this email already exists.",
                statusCode: 409));
        }

        var user = new User
        {
            Email = request.Email.Trim(),
            NormalizedEmail = email,
            DisplayName = request.DisplayName.Trim(),
            PasswordHash = _passwordHasher.Hash(request.Password),
            Role = "User",
        };
        await _users.AddAsync(user, cancellationToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
        return Ok(ToResponse(user));
    }

    [HttpPost("login")]
    public async Task<ActionResult<AuthResponse>> Login(
        [FromBody] LoginRequest request,
        CancellationToken cancellationToken)
    {
        var user = await _users.GetByNormalizedEmailAsync(
            NormalizeEmail(request.Email), cancellationToken);
        if (user == null || !_passwordHasher.Verify(request.Password, user.PasswordHash))
        {
            return Unauthorized(Problem(
                title: "Invalid Credentials",
                detail: "Email or password is incorrect.",
                statusCode: 401));
        }

        return Ok(ToResponse(user));
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<ActionResult<AuthUserDto>> Me(CancellationToken cancellationToken)
    {
        var subject = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub");
        if (!Guid.TryParse(subject, out var userId))
        {
            return Unauthorized();
        }

        var user = await _users.GetByIdAsync(userId, cancellationToken);
        return user == null ? Unauthorized() : Ok(ToDto(user));
    }

    private AuthResponse ToResponse(User user)
    {
        var (token, expiresAtUtc) = _tokens.CreateAccessToken(user);
        return new AuthResponse(token, expiresAtUtc, ToDto(user));
    }

    private static AuthUserDto ToDto(User user) =>
        new(user.Id, user.Email, user.DisplayName, user.Role);

    private static string NormalizeEmail(string? email) =>
        (email ?? string.Empty).Trim().ToLowerInvariant();

    private static bool IsValidEmail(string email)
    {
        var at = email.IndexOf('@');
        return at > 0 && at < email.Length - 1 && email.IndexOf('.', at) > at + 1;
    }
}
`;

  const productsController = `using Application.Common.Interfaces;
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

    public ProductsController(IProductRepository products, IUnitOfWork unitOfWork)
    {
        _products = products;
        _unitOfWork = unitOfWork;
    }

    [HttpGet]
    public async Task<ActionResult<List<ProductDto>>> GetAll(CancellationToken cancellationToken)
    {
        var products = await _products.GetAllAsync(cancellationToken);
        return Ok(products.Select(ToDto).ToList());
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ProductDto>> GetById(Guid id, CancellationToken cancellationToken)
    {
        var product = await _products.GetByIdAsync(id, cancellationToken);
        return product == null ? NotFound() : Ok(ToDto(product));
    }

    [Authorize]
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
        };
        await _products.AddAsync(product, cancellationToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
        return CreatedAtAction(nameof(GetById), new { id = product.Id }, ToDto(product));
    }

    private static ProductDto ToDto(Product product) =>
        new(product.Id, product.Name, product.Description, product.Price, product.CreatedAtUtc);
}
`;

  const programCs = `using System.Text;
using API.Auth;
using Application.Common.Interfaces;
using Domain.Entities;
using Infrastructure.Auth;
using Infrastructure.Persistence;
using Infrastructure.Persistence.Repositories;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();

// CORS: explicit frontend origins only. Override with the
// CORS_ALLOWED_ORIGINS environment variable (comma-separated).
var corsOrigins = (Environment.GetEnvironmentVariable("CORS_ALLOWED_ORIGINS")
        ?? string.Join(",", builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
            ?? new[] { "http://localhost:3000", "http://localhost:5173" }))
    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
builder.Services.AddCors(options =>
{
    options.AddPolicy("Frontend", policy =>
        policy.WithOrigins(corsOrigins).AllowAnyHeader().AllowAnyMethod());
});

// Database: PostgreSQL by default for the golden presets; SQLite is
// supported for local development and tests. Switch with
// DATABASE_PROVIDER=SQLite and CONNECTION_STRING=Data Source=app.db.
var databaseProvider = Environment.GetEnvironmentVariable("DATABASE_PROVIDER")
    ?? builder.Configuration["Database:Provider"]
    ?? "${defaultProvider}";
var configuredConnection = builder.Configuration.GetConnectionString("DefaultConnection");
var connectionString = Environment.GetEnvironmentVariable("CONNECTION_STRING")
    ?? (string.IsNullOrWhiteSpace(configuredConnection) ? "${defaultConnection}" : configuredConnection);

builder.Services.AddDbContext<ApplicationDbContext>(options =>
{
    if (string.Equals(databaseProvider, "SQLite", StringComparison.OrdinalIgnoreCase))
    {
        options.UseSqlite(connectionString, sqlite =>
            sqlite.MigrationsAssembly("Infrastructure.Migrations.SQLite"));
    }
    else
    {
        options.UseNpgsql(connectionString, npgsql =>
            npgsql.MigrationsAssembly("Infrastructure.Migrations.PostgreSQL"));
    }
});
builder.Services.AddScoped<IApplicationDbContext>(sp => sp.GetRequiredService<ApplicationDbContext>());
builder.Services.AddScoped<IUnitOfWork>(sp => sp.GetRequiredService<ApplicationDbContext>());
builder.Services.AddScoped<IProductRepository, ProductRepository>();
builder.Services.AddScoped<IUserRepository, UserRepository>();
builder.Services.AddSingleton<IPasswordHasher, BCryptPasswordHasher>();

// JWT: the signing key must come from the environment (JWT_KEY) or
// user-secrets/configuration (Jwt:Key). Never commit a real key.
var jwtKey = Environment.GetEnvironmentVariable("JWT_KEY")
    ?? builder.Configuration["Jwt:Key"];
if (string.IsNullOrWhiteSpace(jwtKey) || jwtKey.Length < 32)
{
    throw new InvalidOperationException(
        "JWT_KEY is not configured or is shorter than 32 characters. " +
        "Copy .env.example to .env, set JWT_KEY, and export it (or use dotnet user-secrets).");
}
var jwtOptions = new JwtOptions(
    jwtKey,
    Environment.GetEnvironmentVariable("JWT_ISSUER") ?? builder.Configuration["Jwt:Issuer"] ?? "template-p-api",
    Environment.GetEnvironmentVariable("JWT_AUDIENCE") ?? builder.Configuration["Jwt:Audience"] ?? "template-p-frontend",
    int.TryParse(builder.Configuration["Jwt:ExpiresMinutes"], out var expiresMinutes) ? expiresMinutes : 60);
builder.Services.AddSingleton(jwtOptions);
builder.Services.AddSingleton<JwtTokenService>();
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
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
builder.Services.AddAuthorization();

var app = builder.Build();

// Database commands:
//   --migrate          apply EF Core migrations, then exit
//   --seed             migrate + seed sample product / optional admin, then exit
//   --migrate-and-run  migrate, then start the API (used by Docker Compose)
if (args.Contains("--migrate") || args.Contains("--seed") || args.Contains("--migrate-and-run"))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    await db.Database.MigrateAsync();

    if (args.Contains("--seed"))
    {
        if (!await db.Products.AnyAsync())
        {
            db.Products.Add(new Product
            {
                Name = "Sample Product",
                Description = "Seeded by Template-P",
                Price = 149.99m,
            });
        }

        // Optional admin seed: only when both variables are provided.
        // There is intentionally no default admin password.
        var adminEmail = Environment.GetEnvironmentVariable("SEED_ADMIN_EMAIL");
        var adminPassword = Environment.GetEnvironmentVariable("SEED_ADMIN_PASSWORD");
        if (!string.IsNullOrWhiteSpace(adminEmail) && !string.IsNullOrWhiteSpace(adminPassword))
        {
            if (adminPassword.Length < 8)
            {
                throw new InvalidOperationException("SEED_ADMIN_PASSWORD must be at least 8 characters.");
            }
            var normalized = adminEmail.Trim().ToLowerInvariant();
            if (!await db.Users.AnyAsync(u => u.NormalizedEmail == normalized))
            {
                var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
                db.Users.Add(new User
                {
                    Email = adminEmail.Trim(),
                    NormalizedEmail = normalized,
                    DisplayName = "Admin",
                    PasswordHash = hasher.Hash(adminPassword),
                    Role = "Admin",
                });
            }
        }
        await db.SaveChangesAsync();
    }

    if (!args.Contains("--migrate-and-run"))
    {
        return;
    }
}

app.UseExceptionHandler();
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors("Frontend");
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/api/health", () => Results.Ok(new
{
    status = "Healthy",
    timestamp = DateTime.UtcNow,
}));
app.MapGet("/api/health/ready", async (ApplicationDbContext db, CancellationToken cancellationToken) =>
{
    var canConnect = await db.Database.CanConnectAsync(cancellationToken);
    return canConnect
        ? Results.Ok(new { status = "Ready", database = databaseProvider })
        : Results.Problem(title: "Database Unavailable", statusCode: 503);
});
app.MapControllers();

app.Run();

public partial class Program
{
}
`;

  const appsettings = {
    Logging: { LogLevel: { Default: 'Information', 'Microsoft.AspNetCore': 'Warning' } },
    AllowedHosts: '*',
    ConnectionStrings: { DefaultConnection: '' },
    Database: { Provider: defaultProvider },
    Cors: { AllowedOrigins: ['http://localhost:3000', 'http://localhost:5173'] },
    Jwt: { Issuer: 'template-p-api', Audience: 'template-p-frontend', ExpiresMinutes: 60 },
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
using Application.Auth;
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
        db.Database.EnsureCreated();
    }

    [Fact]
    public async Task RegisterLoginMeAndProtectedProductFlowWorks()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var client = _factory.CreateClient();
        var email = $"user-{Guid.NewGuid():N}@example.com";

        var register = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email,
            password = "correct-horse-battery",
            displayName = "Test User",
        }, cancellationToken);
        Assert.Equal(HttpStatusCode.OK, register.StatusCode);
        var registered = await register.Content.ReadFromJsonAsync<AuthResponse>(cancellationToken);
        Assert.NotNull(registered);
        Assert.False(string.IsNullOrWhiteSpace(registered!.AccessToken));
        Assert.Equal(email, registered.User.Email);

        var duplicate = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email,
            password = "correct-horse-battery",
            displayName = "Test User",
        }, cancellationToken);
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);

        var badLogin = await client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            email,
            password = "wrong-password",
        }, cancellationToken);
        Assert.Equal(HttpStatusCode.Unauthorized, badLogin.StatusCode);

        var login = await client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            email,
            password = "correct-horse-battery",
        }, cancellationToken);
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var session = await login.Content.ReadFromJsonAsync<AuthResponse>(cancellationToken);
        Assert.NotNull(session);

        var anonymousCreate = await client.PostAsJsonAsync("/api/v1/products", new
        {
            name = "Anonymous Product",
            description = "Should be rejected",
            price = 10m,
        }, cancellationToken);
        Assert.Equal(HttpStatusCode.Unauthorized, anonymousCreate.StatusCode);

        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", session!.AccessToken);

        var me = await client.GetFromJsonAsync<AuthUserDto>("/api/v1/auth/me", cancellationToken);
        Assert.NotNull(me);
        Assert.Equal(email, me!.Email);

        var create = await client.PostAsJsonAsync("/api/v1/products", new
        {
            name = "Authenticated Product",
            description = "Created through the protected endpoint",
            price = 42.50m,
        }, cancellationToken);
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var product = await create.Content.ReadFromJsonAsync<ProductDto>(cancellationToken);
        Assert.NotNull(product);
        Assert.Equal("Authenticated Product", product!.Name);

        var products = await client.GetFromJsonAsync<List<ProductDto>>("/api/v1/products", cancellationToken);
        Assert.NotNull(products);
        Assert.Contains(products!, p => p.Id == product.Id);
    }

    [Fact]
    public async Task HealthEndpointResponds()
    {
        var client = _factory.CreateClient();
        var response = await client.GetAsync("/api/health", TestContext.Current.CancellationToken);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    public sealed class ApiFactory : WebApplicationFactory<Program>
    {
        private readonly string _databasePath = Path.Combine(
            Path.GetTempPath(), $"template-p-tests-{Guid.NewGuid():N}.db");

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Testing");
            builder.UseSetting("Database:Provider", "SQLite");
            builder.UseSetting("ConnectionStrings:DefaultConnection", $"Data Source={_databasePath}");
            builder.UseSetting("Jwt:Key", "test-only-jwt-key-at-least-32-characters");
            builder.UseSetting("Jwt:Issuer", "template-p-api");
            builder.UseSetting("Jwt:Audience", "template-p-frontend");
        }

        protected override void Dispose(bool disposing)
        {
            base.Dispose(disposing);
            if (disposing && File.Exists(_databasePath))
            {
                File.Delete(_databasePath);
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
\t\t{55555555-5555-5555-5555-555555555555}.Release|Any CPU.Build.0 = Release|Any CPU
\t\t{66666666-6666-6666-6666-666666666666}.Debug|Any CPU.ActiveCfg = Debug|Any CPU
\t\t{66666666-6666-6666-6666-666666666666}.Debug|Any CPU.Build.0 = Debug|Any CPU
\t\t{66666666-6666-6666-6666-666666666666}.Release|Any CPU.ActiveCfg = Release|Any CPU
\t\t{66666666-6666-6666-6666-666666666666}.Release|Any CPU.Build.0 = Release|Any CPU
\tEndGlobalSection
EndGlobal
`;

  return [
    ...getDotnetCleanSharedOperations(database),
    { kind: 'createFile', path: 'apps/backend/Backend.sln', content: solution },
    { kind: 'createFile', path: 'apps/backend/src/Domain/Entities/User.cs', content: userEntity },
    { kind: 'createFile', path: 'apps/backend/src/Application/Auth/AuthDtos.cs', content: authDtos },
    {
      kind: 'createFile',
      path: 'apps/backend/src/Application/Common/Interfaces/Repositories.cs',
      content: repositoryInterfaces,
    },
    {
      kind: 'createFile',
      path: 'apps/backend/src/Infrastructure/Infrastructure.csproj',
      content: infraCsproj,
    },
    {
      kind: 'createFile',
      path: 'apps/backend/src/Infrastructure/Persistence/ApplicationDbContext.cs',
      content: dbContext,
    },
    {
      kind: 'createFile',
      path: 'apps/backend/src/Infrastructure/Persistence/Repositories/Repositories.cs',
      content: repositories,
    },
    {
      kind: 'createFile',
      path: 'apps/backend/src/Infrastructure/Auth/BCryptPasswordHasher.cs',
      content: passwordHasher,
    },
    { kind: 'createFile', path: 'apps/backend/src/API/API.csproj', content: apiCsproj },
    { kind: 'createFile', path: 'apps/backend/src/API/Auth/JwtTokenService.cs', content: jwtTokenService },
    {
      kind: 'createFile',
      path: 'apps/backend/src/API/Controllers/AuthController.cs',
      content: authController,
    },
    {
      kind: 'createFile',
      path: 'apps/backend/src/API/Controllers/ProductsController.cs',
      content: productsController,
    },
    { kind: 'createFile', path: 'apps/backend/src/API/Program.cs', content: programCs },
    {
      kind: 'createFile',
      path: 'apps/backend/src/API/appsettings.json',
      content: JSON.stringify(appsettings, null, 2) + '\n',
    },
    {
      kind: 'createFile',
      path: 'apps/backend/tests/API.Tests/API.Tests.csproj',
      content: testCsproj,
    },
    {
      kind: 'createFile',
      path: 'apps/backend/tests/API.Tests/AuthFlowTests.cs',
      content: authFlowTests,
    },
    {
      kind: 'createFile',
      path: 'global.json',
      content: JSON.stringify({ test: { runner: 'Microsoft.Testing.Platform' } }, null, 2) + '\n',
    },
    {
      kind: 'createFile',
      path: 'apps/backend/global.json',
      content: JSON.stringify({ test: { runner: 'Microsoft.Testing.Platform' } }, null, 2) + '\n',
    },
    ...getGoldenMigrationOperations(),
  ];
}
