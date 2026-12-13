import type { FileOperation } from '../operations.js';

/**
 * Persistence layer for the .NET Clean backend when no database is
 * selected. The API project references Infrastructure and registers
 * ApplicationDbContext unconditionally, so a database-less scaffold
 * still needs this project to build; data lives in a process-wide
 * in-memory store instead of a real database.
 */
export function getDotnetInMemoryOperations(): FileOperation[] {
  const infraCsproj = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\\Application\\Application.csproj" />
  </ItemGroup>
</Project>
`;

  const dbContext = `using System.Collections.Concurrent;
using Application.Common.Interfaces;
using Domain.Entities;

namespace Infrastructure.Persistence;

public class ApplicationDbContext : IApplicationDbContext
{
    private static readonly ConcurrentDictionary<Guid, Product> Store = new();

    public Task<List<Product>> GetProductsAsync(CancellationToken cancellationToken = default)
    {
        return Task.FromResult(Store.Values.OrderBy(p => p.CreatedAtUtc).ToList());
    }

    public Task<Product?> GetProductByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        Store.TryGetValue(id, out var product);
        return Task.FromResult(product);
    }

    public Task<Product> CreateProductAsync(Product product, CancellationToken cancellationToken = default)
    {
        Store[product.Id] = product;
        return Task.FromResult(product);
    }

    public Task<bool> DeleteProductAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return Task.FromResult(Store.TryRemove(id, out _));
    }
}
`;

  return [
    { kind: 'createFile', path: 'apps/backend/src/Infrastructure/Infrastructure.csproj', content: infraCsproj },
    { kind: 'createFile', path: 'apps/backend/src/Infrastructure/Persistence/ApplicationDbContext.cs', content: dbContext },
  ];
}
