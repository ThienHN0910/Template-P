import type { FileOperation } from '../operations.js';
import { NUGET_VERSIONS } from '../../../versions.js';

const EF_PROVIDERS: Record<string, { use: string; defaultConnection: string }> = {
  postgresql: {
    use: 'UseNpgsql(connectionString)',
    defaultConnection:
      'Host=localhost;Port=5432;Database=appdb;Username=postgres;Password=<db_password>',
  },
  mysql: {
    use: 'UseMySQL(connectionString)',
    defaultConnection: 'Server=localhost;Port=3306;Database=appdb;User=root;Password=<db_password>;',
  },
  sqlserver: {
    use: 'UseSqlServer(connectionString)',
    defaultConnection:
      'Server=localhost,1433;Database=appdb;User Id=sa;Password=<db_password>;TrustServerCertificate=True;',
  },
  sqlite: { use: 'UseSqlite(connectionString)', defaultConnection: 'Data Source=app.db' },
};

export function getDotnetCleanSharedOperations(database = 'postgresql'): FileOperation[] {
  const ef = EF_PROVIDERS[database];

  const domainCsproj = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
`;

  const productEntity = `namespace Domain.Entities;

public class Product
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public decimal Price { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}
`;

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

  const productDto = `namespace Application.Products;

public record ProductDto(Guid Id, string Name, string Description, decimal Price, DateTime CreatedAtUtc);
public record CreateProductRequest(string Name, string Description, decimal Price);
public record UpdateProductRequest(string Name, string Description, decimal Price);
`;

  const iDbContext = `using Domain.Entities;

namespace Application.Common.Interfaces;

public interface IApplicationDbContext
{
    Task<List<Product>> GetProductsAsync(CancellationToken cancellationToken = default);
    Task<Product?> GetProductByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<Product> CreateProductAsync(Product product, CancellationToken cancellationToken = default);
    Task<bool> DeleteProductAsync(Guid id, CancellationToken cancellationToken = default);
}
`;

  return [
    { kind: 'createFile', path: 'apps/backend/src/Domain/Domain.csproj', content: domainCsproj },
    { kind: 'createFile', path: 'apps/backend/src/Domain/Entities/Product.cs', content: productEntity },
    { kind: 'createFile', path: 'apps/backend/src/Application/Application.csproj', content: appCsproj },
    { kind: 'createFile', path: 'apps/backend/src/Application/Products/ProductDto.cs', content: productDto },
    { kind: 'createFile', path: 'apps/backend/src/Application/Common/Interfaces/IApplicationDbContext.cs', content: iDbContext },
    {
      kind: 'createFile',
      path: 'apps/backend/src/API/appsettings.Development.json',
      content:
        JSON.stringify(
          {
            Logging: { LogLevel: { Default: 'Debug', 'Microsoft.AspNetCore': 'Information' } },
            ConnectionStrings: {
              DefaultConnection: ef
                ? ef.defaultConnection
                : database === 'mongodb'
                  ? 'mongodb://localhost:27017/appdb'
                  : '',
            },
          },
          null,
          2,
        ) + '\n',
    },
    {
      kind: 'createFile',
      path: 'apps/backend/src/API/Properties/launchSettings.json',
      content:
        JSON.stringify(
          {
            $schema: 'https://json.schemastore.org/launchsettings.json',
            profiles: {
              http: {
                commandName: 'Project',
                applicationUrl: 'http://localhost:5000',
                environmentVariables: { ASPNETCORE_ENVIRONMENT: 'Development' },
              },
            },
          },
          null,
          2,
        ) + '\n',
    },
  ];
}

export function getDotnetCleanOperations(projectName: string, database = 'postgresql'): FileOperation[] {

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
    <PackageReference Include="Microsoft.AspNetCore.OpenApi" Version="${NUGET_VERSIONS['Microsoft.AspNetCore.OpenApi']}" />
  </ItemGroup>
</Project>
`;

  const productsController = `using Application.Common.Interfaces;
using Application.Products;
using Domain.Entities;
using Microsoft.AspNetCore.Mvc;

namespace API.Controllers;

[ApiController]
[Route("api/v1/[controller]")]
public class ProductsController : ControllerBase
{
    private readonly IApplicationDbContext _db;

    public ProductsController(IApplicationDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    public async Task<ActionResult<List<ProductDto>>> GetAll(CancellationToken ct)
    {
        var products = await _db.GetProductsAsync(ct);
        return Ok(products.Select(p => new ProductDto(p.Id, p.Name, p.Description, p.Price, p.CreatedAtUtc)));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ProductDto>> GetById(Guid id, CancellationToken ct)
    {
        var product = await _db.GetProductByIdAsync(id, ct);
        if (product == null) return NotFound();
        return Ok(new ProductDto(product.Id, product.Name, product.Description, product.Price, product.CreatedAtUtc));
    }

    [HttpPost]
    public async Task<ActionResult<ProductDto>> Create([FromBody] CreateProductRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
        {
            return BadRequest(ProblemDetailsFactory.CreateProblemDetails(HttpContext, statusCode: 400, title: "Validation Error", detail: "Product name is required."));
        }

        var product = new Product
        {
            Name = request.Name,
            Description = request.Description,
            Price = request.Price
        };

        var created = await _db.CreateProductAsync(product, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, new ProductDto(created.Id, created.Name, created.Description, created.Price, created.CreatedAtUtc));
    }
}
`;

  const ef = EF_PROVIDERS[database];
  const persistenceRegistration = ef
    ? `var configuredConnection = builder.Configuration.GetConnectionString("DefaultConnection");
var connectionString = string.IsNullOrWhiteSpace(configuredConnection)
    ? Environment.GetEnvironmentVariable("CONNECTION_STRING") ?? "${ef.defaultConnection}"
    : configuredConnection;

builder.Services.AddDbContext<ApplicationDbContext>(options => options.${ef.use});
builder.Services.AddScoped<IApplicationDbContext>(sp => sp.GetRequiredService<ApplicationDbContext>());`
    : database === 'mongodb'
      ? `var configuredMongo = builder.Configuration.GetConnectionString("DefaultConnection");
var mongoUri = string.IsNullOrWhiteSpace(configuredMongo)
    ? Environment.GetEnvironmentVariable("MONGODB_URI") ?? "mongodb://localhost:27017/appdb"
    : configuredMongo;

builder.Services.AddSingleton<IMongoClient>(_ => new MongoClient(mongoUri));
builder.Services.AddSingleton(sp =>
    sp.GetRequiredService<IMongoClient>().GetDatabase(new MongoUrl(mongoUri).DatabaseName ?? "appdb"));
builder.Services.AddScoped<IApplicationDbContext, ApplicationDbContext>();`
      : 'builder.Services.AddScoped<IApplicationDbContext, ApplicationDbContext>();';
  const efUsings = ef ? 'using Microsoft.EntityFrameworkCore;\n' : '';
  const mongoUsings = database === 'mongodb' ? 'using MongoDB.Driver;\n' : '';
  const migrateBlock = ef
    ? `
if (args.Contains("--migrate") || args.Contains("--seed"))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    // Phase 1: EnsureCreated so the base runs before EF migrations exist.
    // Switch to Database.MigrateAsync() once the first migration is added.
    await db.Database.EnsureCreatedAsync();
    if (args.Contains("--seed") && !await db.Products.AnyAsync())
    {
        db.Products.Add(new Domain.Entities.Product
        {
            Name = "Sample Product",
            Description = "Seeded by Template-P",
            Price = 149.99m,
        });
        await db.SaveChangesAsync();
    }
    return;
}
`
    : '';

  const programCs = `using Application.Common.Interfaces;
using Infrastructure.Persistence;
${efUsings}${mongoUsings}
var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddCors(options =>
{
    var origins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
        ?? new[] { "http://localhost:3000", "http://localhost:5173" };
    options.AddPolicy("Frontend", policy =>
        policy.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod());
});
${persistenceRegistration}

var app = builder.Build();
${migrateBlock}
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors("Frontend");
app.UseAuthorization();
app.MapGet("/api/health", () => Results.Ok(new
{
    status = "Healthy",
    timestamp = DateTime.UtcNow,
}));
app.MapControllers();

app.Run();
`;

  const slnContent = `Microsoft Visual Studio Solution File, Format Version 12.00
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
Global
	GlobalSection(SolutionConfigurationPlatforms) = preSolution
		Debug|Any CPU = Debug|Any CPU
		Release|Any CPU = Release|Any CPU
	EndGlobalSection
	GlobalSection(ProjectConfigurationPlatforms) = postSolution
		{11111111-1111-1111-1111-111111111111}.Debug|Any CPU.ActiveCfg = Debug|Any CPU
		{11111111-1111-1111-1111-111111111111}.Debug|Any CPU.Build.0 = Debug|Any CPU
		{11111111-1111-1111-1111-111111111111}.Release|Any CPU.ActiveCfg = Release|Any CPU
		{11111111-1111-1111-1111-111111111111}.Release|Any CPU.Build.0 = Release|Any CPU
		{22222222-2222-2222-2222-222222222222}.Debug|Any CPU.ActiveCfg = Debug|Any CPU
		{22222222-2222-2222-2222-222222222222}.Debug|Any CPU.Build.0 = Debug|Any CPU
		{22222222-2222-2222-2222-222222222222}.Release|Any CPU.ActiveCfg = Release|Any CPU
		{22222222-2222-2222-2222-222222222222}.Release|Any CPU.Build.0 = Release|Any CPU
		{33333333-3333-3333-3333-333333333333}.Debug|Any CPU.ActiveCfg = Debug|Any CPU
		{33333333-3333-3333-3333-333333333333}.Debug|Any CPU.Build.0 = Debug|Any CPU
		{33333333-3333-3333-3333-333333333333}.Release|Any CPU.ActiveCfg = Release|Any CPU
		{33333333-3333-3333-3333-333333333333}.Release|Any CPU.Build.0 = Release|Any CPU
		{44444444-4444-4444-4444-444444444444}.Debug|Any CPU.ActiveCfg = Debug|Any CPU
		{44444444-4444-4444-4444-444444444444}.Debug|Any CPU.Build.0 = Debug|Any CPU
		{44444444-4444-4444-4444-444444444444}.Release|Any CPU.ActiveCfg = Release|Any CPU
		{44444444-4444-4444-4444-444444444444}.Release|Any CPU.Build.0 = Release|Any CPU
	EndGlobalSection
EndGlobal
`;

  return [
    { kind: 'createFile', path: 'apps/backend/Backend.sln', content: slnContent },
    ...getDotnetCleanSharedOperations(database),
    { kind: 'createFile', path: 'apps/backend/src/API/API.csproj', content: apiCsproj },
    { kind: 'createFile', path: 'apps/backend/src/API/Controllers/ProductsController.cs', content: productsController },
    { kind: 'createFile', path: 'apps/backend/src/API/Program.cs', content: programCs },
    {
      kind: 'createFile',
      path: 'apps/backend/src/API/appsettings.json',
      content:
        JSON.stringify(
          {
            Logging: { LogLevel: { Default: 'Information', 'Microsoft.AspNetCore': 'Warning' } },
            AllowedHosts: '*',
            ConnectionStrings: { DefaultConnection: '' },
            Cors: { AllowedOrigins: ['http://localhost:3000', 'http://localhost:5173'] },
          },
          null,
          2,
        ) + '\n',
    },
  ];
}
