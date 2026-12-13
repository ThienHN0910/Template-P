import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { inspectEnvironment } from '../src/installer/inspector.js';
import { resolveCapabilities } from '../src/engine/resolver/resolver.js';
import { BUILTIN_PRESETS, EXPERIMENTAL_PRESETS, GOLDEN_PRESETS } from '../src/engine/configuration/presets.js';
import { getDotnetEfOperations } from '../src/engine/composer/layers/dotnet-ef.js';
import { scaffoldProject } from '../src/scaffolder/orchestrator.js';
import type { ProjectConfig } from '../src/types.js';

const tempDirs: string[] = [];

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

describe('Ticket 01 seams and v2 bug fixes', () => {
  it('inspectEnvironment checks .NET 10 and Python 3.13 via injectable CommandRunner', async () => {
    const runner = vi.fn().mockRejectedValue(new Error('not installed'));

    const dotnetResults = await inspectEnvironment('dotnet', { targetVersion: '10', runner });
    const dotnet = dotnetResults.find((r) => r.tool === 'dotnet');
    expect(dotnet?.installed).toBe(false);
    expect(dotnet?.requiredFor).toContain('.NET 10');
    expect(dotnet?.installerCommand.win32.steps[0].args).toContain('Microsoft.DotNet.SDK.10');

    const pyResults = await inspectEnvironment('fastapi', { runner });
    const py = pyResults.find((r) => r.tool === 'python');
    expect(py?.installed).toBe(false);
    expect(py?.installerCommand.darwin.steps[0].args).toContain('python@3.13');
  });

  it('reports honest supportTier for golden vs experimental presets', () => {
    for (const name of GOLDEN_PRESETS) {
      const resolution = resolveCapabilities(BUILTIN_PRESETS[name]);
      expect(resolution.supportTier, name).toBe('verified');
    }
    for (const name of EXPERIMENTAL_PRESETS) {
      const resolution = resolveCapabilities(BUILTIN_PRESETS[name]);
      expect(resolution.supportTier, name).toBe('experimental');
    }
  });

  it('parameterizes EF Core persistence behind single getDotnetEfOperations module', () => {
    const pg = getDotnetEfOperations('postgresql');
    const sqlite = getDotnetEfOperations('sqlite');
    const mysql = getDotnetEfOperations('mysql');
    const mssql = getDotnetEfOperations('sqlserver');

    expect(pg.find((o) => o.path.endsWith('Infrastructure.csproj'))?.content).toContain('Npgsql.EntityFrameworkCore.PostgreSQL');
    expect(sqlite.find((o) => o.path.endsWith('Infrastructure.csproj'))?.content).toContain('SQLitePCLRaw.bundle_e_sqlite3');
    expect(mysql.find((o) => o.path.endsWith('Infrastructure.csproj'))?.content).toContain('MySql.EntityFrameworkCore');
    expect(mssql.find((o) => o.path.endsWith('Infrastructure.csproj'))?.content).toContain('Microsoft.EntityFrameworkCore.SqlServer');
  });

  it('v2 scaffolder replaces __BE_PORT__ in frontend proxy, handles dotnet --db none, and sanitizes mcp.json', async () => {
    const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'tp-v2-fixes-'));
    tempDirs.push(root);
    const targetDir = path.join(root, 'v2-app');

    const config: ProjectConfig = {
      projectName: 'v2-app',
      packageManager: 'pnpm',
      backend: { type: 'dotnet', architecture: 'webapi-ddd', version: '8.0' },
      database: 'none',
      frontend: {
        type: 'react',
        features: {
          typescript: true,
          router: true,
          stateManagement: 'none',
          linter: 'eslint',
          prettier: true,
          vitest: false,
          darkMode: true,
          styling: 'tailwind',
          i18n: false,
        },
      },
      ide: [],
      ai: { enabled: true, agents: ['claude'], packages: [], mcp: true },
      offline: true,
      targetDir,
    };

    await scaffoldProject(config);

    const viteConfig = fs.readFileSync(path.join(targetDir, 'apps/frontend/vite.config.ts'), 'utf8');
    expect(viteConfig).not.toContain('__BE_PORT__');
    expect(viteConfig).toContain('http://localhost:5050');

    const di = fs.readFileSync(
      path.join(targetDir, 'apps/backend/src/Infrastructure/DependencyInjection.cs'),
      'utf8',
    );
    expect(di).toContain('"none"');
    expect(di).toContain('StringComparison.OrdinalIgnoreCase');

    const program = fs.readFileSync(path.join(targetDir, 'apps/backend/src/API/Program.cs'), 'utf8');
    expect(program).toContain('EnsureCreated');
    expect(program).toContain('DatabaseProvider');

    const mcp = fs.readFileSync(path.join(targetDir, 'mcp.json'), 'utf8');
    expect(mcp).not.toContain('@modelcontextprotocol/server-chrome-devtools');
    expect(mcp).toContain('chrome-devtools-mcp');
    expect(mcp).not.toContain('postgres:postgres@');
    expect(mcp).toContain('${DATABASE_URL}');
  });
});
