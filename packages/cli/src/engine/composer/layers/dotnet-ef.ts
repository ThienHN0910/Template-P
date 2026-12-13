import type { FileOperation } from '../operations.js';
import { NUGET_VERSIONS } from '../../../versions.js';

export type DotnetEfProvider = 'postgresql' | 'sqlite' | 'mysql' | 'sqlserver';

interface DotnetEfProviderMeta {
  packages: Array<{ name: keyof typeof NUGET_VERSIONS }>;
}

const PROVIDER_META: Record<DotnetEfProvider, DotnetEfProviderMeta> = {
  postgresql: {
    packages: [{ name: 'Npgsql.EntityFrameworkCore.PostgreSQL' }],
  },
  sqlite: {
    packages: [
      { name: 'Microsoft.EntityFrameworkCore.Sqlite' },
      { name: 'SQLitePCLRaw.bundle_e_sqlite3' },
    ],
  },
  mysql: {
    packages: [{ name: 'MySql.EntityFrameworkCore' }],
  },
  sqlserver: {
    packages: [{ name: 'Microsoft.EntityFrameworkCore.SqlServer' }],
  },
};

export function getDotnetEfOperations(provider: DotnetEfProvider): FileOperation[] {
  const meta = PROVIDER_META[provider];
  const providerPackageRefs = meta.packages
    .map(
      (pkg) =>
        `    <PackageReference Include="${pkg.name}" Version="${NUGET_VERSIONS[pkg.name]}" />`,
    )
    .join('\n');

  const infraCsproj = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\\Application\\Application.csproj" />
    <PackageReference Include="Microsoft.EntityFrameworkCore" Version="${NUGET_VERSIONS['Microsoft.EntityFrameworkCore']}" />
${providerPackageRefs}
  </ItemGroup>
</Project>
`;

  const dbContext = `using Application.Common.Interfaces;
using Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence;

public class ApplicationDbContext : DbContext, IApplicationDbContext
{
    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : base(options)
    {
    }

    public DbSet<Product> Products => Set<Product>();

    public async Task<List<Product>> GetProductsAsync(CancellationToken cancellationToken = default)
    {
        return await Products.AsNoTracking().ToListAsync(cancellationToken);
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
            entity.Property(e => e.Price).HasPrecision(18, 2);
        });
    }
}
`;

  return [
    { kind: 'createFile', path: 'apps/backend/src/Infrastructure/Infrastructure.csproj', content: infraCsproj },
    { kind: 'createFile', path: 'apps/backend/src/Infrastructure/Persistence/ApplicationDbContext.cs', content: dbContext },
  ];
}
