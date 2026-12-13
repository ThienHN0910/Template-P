import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BUILTIN_PRESETS, executeDryRun } from '../src/engine/index.js';
import {
  assertScaffoldTargetIsAvailable,
  collectScaffoldOperations,
  resolveScaffoldPath,
  scaffoldStack,
} from '../src/engine/scaffolder.js';
import { resolveProjectTarget } from '../src/project-target.js';

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe('CLI Dry Run Integration', () => {
  it('executes a dry run from a preset name', () => {
    const plan = executeDryRun({ preset: 'dotnet-clean-react', name: 'preset-demo' });
    expect(plan.projectName).toBe('preset-demo');
    expect(plan.plannedCapabilities).toContain('backend/aspnet-core');
    expect(plan.supportTier).toBe('verified');
  });

  it.each(Object.keys(BUILTIN_PRESETS))('dry-runs builtin preset %s', (preset) => {
    const plan = executeDryRun({ preset, name: 'preset-demo' });
    expect(plan.projectName).toBe('preset-demo');
    expect(plan.plannedCapabilities.length).toBeGreaterThan(0);
  });

  it('defaults a bare dry run to dotnet-clean-react', () => {
    const plan = executeDryRun({ name: 'bare-demo' });
    expect(plan.plannedCapabilities).toContain('backend/aspnet-core');
    expect(plan.plannedCapabilities).toContain('frontend/react');
  });

  it('reflects explicit selection flags instead of silently defaulting to dotnet', () => {
    const plan = executeDryRun({
      name: 'node-demo',
      backend: 'node',
      arch: 'fastify-clean',
      frontend: 'vue3',
      database: 'postgres',
      packageManager: 'npm',
    });
    expect(plan.projectName).toBe('node-demo');
    expect(plan.plannedCapabilities).toContain('backend/fastify');
    expect(plan.plannedCapabilities).toContain('frontend/vue');
    expect(plan.plannedCapabilities).toContain('database/postgresql');
    expect(plan.plannedCapabilities).not.toContain('backend/aspnet-core');
    expect(plan.commands[0].command).toBe('npm');
  });

  it('infers the backend from a lone architecture flag', () => {
    const plan = executeDryRun({ name: 'arch-demo', arch: 'fastify-clean' });
    expect(plan.plannedCapabilities).toContain('backend/fastify');
  });

  it('applies a package-manager override to a preset dry run', () => {
    const plan = executeDryRun({ preset: 'dotnet-clean-react', packageManager: 'bun' });
    expect(plan.commands[0].command).toBe('bun');
  });

  it.each(['dotnet-clean-vue', 'dotnet-clean-react', 'dotnet-clean-api'])(
    'dry-run file list exactly matches real scaffold output for golden preset %s',
    async (preset) => {
      const plan = executeDryRun({ preset, name: 'accuracy-demo' });

      const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'template-p-dryrun-accuracy-'));
      temporaryDirectories.push(parent);
      const target = path.join(parent, 'app');
      const config = structuredClone(BUILTIN_PRESETS[preset]);
      config.project.name = 'accuracy-demo';
      await scaffoldStack(config, target);

      const actual: string[] = [];
      const walk = (dir: string, prefix: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (entry.name === '.git') continue;
          const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
          if (entry.isDirectory()) walk(path.join(dir, entry.name), relative);
          else actual.push(relative);
        }
      };
      walk(target, '');

      expect([...plan.filesToCreate].sort()).toEqual(actual.sort());
      // The old hard-coded plan listed 4-5 files; the real golden
      // output is an order of magnitude larger.
      expect(plan.filesToCreate.length).toBeGreaterThan(50);
      expect(plan.filesToCreate).toContain('AGENTS.md');
      expect(plan.filesToCreate).toContain('.mcp.json');
    },
  );

  it('collectScaffoldOperations matches the dry-run plan without writing', () => {
    const plan = executeDryRun({ preset: 'dotnet-clean-vue', name: 'collect-demo' });
    const config = structuredClone(BUILTIN_PRESETS['dotnet-clean-vue']);
    config.project.name = 'collect-demo';
    expect(collectScaffoldOperations(config).files).toEqual(plan.filesToCreate);
  });

  it('rejects combining a preset with selection flags', () => {
    expect(() =>
      executeDryRun({ preset: 'dotnet-clean-react', backend: 'node' }),
    ).toThrow('Cannot combine --preset with selection options');
  });

  it('rejects an invalid project name instead of producing a plan', () => {
    expect(() => executeDryRun({ name: '../escape' })).toThrow('Invalid project name');
    expect(() => executeDryRun({ preset: 'dotnet-clean-react', name: 'MyApp' })).toThrow(
      'Invalid project name',
    );
  });

  it('errors clearly for selections with no faithful v3 mapping', () => {
    expect(() =>
      executeDryRun({ backend: 'dotnet', arch: 'webapi-mvc', frontend: 'react', database: 'postgres' }),
    ).toThrow('webapi-mvc');
    expect(() =>
      executeDryRun({ backend: 'node', arch: 'blank', frontend: 'react', database: 'none' }),
    ).toThrow('blank');
    expect(() =>
      executeDryRun({ backend: 'dotnet', arch: 'blank', frontend: 'react', database: 'postgres' }),
    ).toThrow('requires database "none"');
    // v3-only values are preset-only, not part of the default selection surface.
    expect(() => executeDryRun({ backend: 'dotnet', database: 'sqlserver' })).toThrow(
      'Unsupported database: sqlserver',
    );
    expect(() => executeDryRun({ frontend: 'none' })).toThrow('Unsupported frontend: none');
  });
});

describe('preset target safety', () => {
  it('rejects path traversal and invalid names when resolving a preset target', () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'template-p-preset-'));
    temporaryDirectories.push(parent);
    expect(() => resolveProjectTarget(parent, '../escape')).toThrow();
    expect(() => resolveProjectTarget(parent, 'MyApp')).toThrow();
    expect(resolveProjectTarget(parent, 'safe-app')).toBe(path.join(parent, 'safe-app'));
  });

  it('refuses to scaffold into a non-empty existing directory', async () => {
    const target = fs.mkdtempSync(path.join(os.tmpdir(), 'template-p-nonempty-'));
    temporaryDirectories.push(target);
    fs.writeFileSync(path.join(target, 'keep.txt'), 'keep');

    expect(() => assertScaffoldTargetIsAvailable(target)).toThrow('already exists and is not empty');
    await expect(
      scaffoldStack(BUILTIN_PRESETS['dotnet-clean-react'], target),
    ).rejects.toThrow('already exists and is not empty');
    // The pre-existing file must be untouched.
    expect(fs.readFileSync(path.join(target, 'keep.txt'), 'utf8')).toBe('keep');
  });

  it('rejects scaffold paths that escape the target directory', () => {
    const target = path.join(os.tmpdir(), 'template-p-target');
    expect(resolveScaffoldPath(target, 'apps/backend/Program.cs')).toBe(
      path.join(target, 'apps/backend/Program.cs'),
    );
    expect(() => resolveScaffoldPath(target, '../escape.txt')).toThrow('escapes the target directory');
    expect(() => resolveScaffoldPath(target, '/etc/passwd')).toThrow('must be relative');
  });
});
