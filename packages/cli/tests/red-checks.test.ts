import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  escapeForDoubleQuotes,
  getWorkspaceBaseOperations,
} from '../src/engine/composer/layers/workspace-base.js';
import {
  assertScaffoldTargetIsAvailable,
  resolveScaffoldPath,
  scaffoldStack,
} from '../src/engine/scaffolder.js';
import { assertTargetDirectoryIsAvailable } from '../src/project-target.js';
import type { StackConfiguration } from '../src/engine/configuration/schema.js';

function envExample(operations: ReturnType<typeof getWorkspaceBaseOperations>): string {
  const op = operations.find((o) => o.path === '.env.example');
  if (!op || op.kind !== 'createFile') throw new Error('missing .env.example operation');
  return op.content;
}

describe('CodeQL incomplete string escaping', () => {
  it('escapes backslashes before double quotes', () => {
    expect(escapeForDoubleQuotes('run "a\\b"')).toBe('run \\"a\\\\b\\"');
    expect(escapeForDoubleQuotes('C:\\tools\\app')).toBe('C:\\\\tools\\\\app');
  });
});

describe('Python SQL Server database URL', () => {
  it('emits an aioodbc SQLAlchemy URL for the python backend', () => {
    const content = envExample(
      getWorkspaceBaseOperations('demo-app', 'pnpm', 'sqlserver', 'react', 'python'),
    );
    expect(content).toContain('DATABASE_URL=mssql+aioodbc://');
    expect(content).not.toContain('DATABASE_URL=sqlserver://');
  });

  it('keeps the Prisma sqlserver scheme for the node backend', () => {
    const content = envExample(
      getWorkspaceBaseOperations('demo-app', 'pnpm', 'sqlserver', 'react', 'node'),
    );
    expect(content).toContain('DATABASE_URL=sqlserver://');
  });
});

describe('symlink and traversal target validation', () => {
  it('rejects a symlinked scaffold target instead of following it', async () => {
    const base = await fsp.mkdtemp(path.join(os.tmpdir(), 'template-p-link-'));
    try {
      const outside = path.join(base, 'outside');
      await fsp.mkdir(outside);
      const link = path.join(base, 'link');
      await fsp.symlink(outside, link, 'dir');
      expect(() => assertScaffoldTargetIsAvailable(link)).toThrow('symbolic link');
      expect(() => assertTargetDirectoryIsAvailable(link)).toThrow('symbolic link');
    } finally {
      await fsp.rm(base, { recursive: true, force: true });
    }
  });

  it('rejects the parent directory itself as a scaffold path', () => {
    expect(() => resolveScaffoldPath('/tmp/demo-app', '..')).toThrow(
      'escapes the target directory',
    );
  });
});

describe('.NET clean API without a database', () => {
  it('scaffolds an in-memory Infrastructure project so the API can build', async () => {
    const base = await fsp.mkdtemp(path.join(os.tmpdir(), 'template-p-nodb-'));
    const target = path.join(base, 'demo-api');
    const config: StackConfiguration = {
      schemaVersion: 1,
      project: { name: 'demo-api', packageManager: 'pnpm' },
      backend: { runtime: 'dotnet', framework: 'aspnet-core', architecture: 'clean' },
      persistence: { database: 'none' },
      frontend: { framework: 'none', rendering: 'none', styling: 'none', features: [] },
      capabilities: {},
    };
    try {
      await scaffoldStack(config, target);
      const infraCsproj = path.join(
        target,
        'apps/backend/src/Infrastructure/Infrastructure.csproj',
      );
      const dbContext = path.join(
        target,
        'apps/backend/src/Infrastructure/Persistence/ApplicationDbContext.cs',
      );
      expect(fs.existsSync(infraCsproj)).toBe(true);
      expect(fs.existsSync(dbContext)).toBe(true);
      expect(await fsp.readFile(dbContext, 'utf8')).toContain(
        'class ApplicationDbContext : IApplicationDbContext',
      );
    } finally {
      await fsp.rm(base, { recursive: true, force: true });
    }
  });
});
