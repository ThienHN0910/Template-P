import { describe, expect, it } from 'vitest';
import path from 'node:path';
import fsp from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { scaffoldStack } from '../../src/engine/scaffolder.js';
import type { StackConfiguration } from '../../src/engine/configuration/schema.js';

const exec = promisify(execFile);

// First-run NuGet restore plus a Release build can exceed a minute on
// cold CI runners; allow generous time and surface build output on failure.
async function dotnetBuild(csproj: string): Promise<string> {
  try {
    const { stdout } = await exec('dotnet', ['build', csproj, '-c', 'Release'], {
      maxBuffer: 32 * 1024 * 1024,
    });
    return stdout;
  } catch (error) {
    const e = error as { stdout?: string; stderr?: string };
    throw new Error(`dotnet build failed for ${csproj}\n${e.stdout ?? ''}\n${e.stderr ?? ''}`);
  }
}

describe('Matrix Compilation Verification', () => {
  it('scaffolds and compiles .NET 10 backend with SQLite adapter', async () => {
    const tmpDir = path.resolve('test-output/build-dotnet-sqlite');
    await fsp.rm(tmpDir, { recursive: true, force: true });

    const config: StackConfiguration = {
      schemaVersion: 1,
      project: { name: 'test-sqlite', packageManager: 'pnpm' },
      backend: { runtime: 'dotnet', framework: 'aspnet-core', architecture: 'clean' },
      persistence: { database: 'sqlite' },
      frontend: { framework: 'none', rendering: 'none', styling: 'none', features: [] },
      capabilities: {},
    };

    try {
      await scaffoldStack(config, tmpDir);

      const apiCsproj = path.join(tmpDir, 'apps/backend/src/API/API.csproj');
      const stdout = await dotnetBuild(apiCsproj);
      expect(stdout).toContain('Build succeeded');
    } finally {
      await fsp.rm(tmpDir, { recursive: true, force: true });
    }
  }, 300000);

  it('scaffolds and compiles .NET 10 backend with SQL Server adapter', async () => {
    const tmpDir = path.resolve('test-output/build-dotnet-sqlserver');
    await fsp.rm(tmpDir, { recursive: true, force: true });

    const config: StackConfiguration = {
      schemaVersion: 1,
      project: { name: 'test-sqlserver', packageManager: 'pnpm' },
      backend: { runtime: 'dotnet', framework: 'aspnet-core', architecture: 'clean' },
      persistence: { database: 'sqlserver' },
      frontend: { framework: 'none', rendering: 'none', styling: 'none', features: [] },
      capabilities: {},
    };

    try {
      await scaffoldStack(config, tmpDir);

      const apiCsproj = path.join(tmpDir, 'apps/backend/src/API/API.csproj');
      const stdout = await dotnetBuild(apiCsproj);
      expect(stdout).toContain('Build succeeded');
    } finally {
      await fsp.rm(tmpDir, { recursive: true, force: true });
    }
  }, 300000);
});
