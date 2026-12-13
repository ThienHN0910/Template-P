import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveAliasedOption } from '../src/cli-options.js';
import { assertTargetDirectoryIsAvailable } from '../src/project-target.js';
import { applyOperations } from '../src/engine/composer/operations.js';
import { VirtualFileSystem } from '../src/engine/composer/virtual-fs.js';
import { generateDockerCompose } from '../src/scaffolder/docker-compose-generator.js';
import type { ProjectConfig } from '../src/types.js';

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe('aliased CLI options', () => {
  it('returns whichever form was passed', () => {
    expect(resolveAliasedOption('postgres', undefined, '--database', '--db')).toBe('postgres');
    expect(resolveAliasedOption(undefined, 'mysql', '--database', '--db')).toBe('mysql');
    expect(resolveAliasedOption(undefined, undefined, '--database', '--db')).toBeUndefined();
  });

  it('accepts both forms when they agree', () => {
    expect(resolveAliasedOption('pnpm', 'pnpm', '--package-manager', '--pm')).toBe('pnpm');
  });

  it('rejects conflicting alias values instead of silently picking one', () => {
    expect(() => resolveAliasedOption('postgres', 'mysql', '--database', '--db')).toThrow(
      'Conflicting options',
    );
    expect(() => resolveAliasedOption('pnpm', 'npm', '--package-manager', '--pm')).toThrow(
      'Conflicting options',
    );
  });
});

describe('target directory checks', () => {
  it('names the real problem when the target path is a file', () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'template-p-target-'));
    temporaryDirectories.push(parent);
    const target = path.join(parent, 'my-app');
    fs.writeFileSync(target, 'not a directory');
    expect(() => assertTargetDirectoryIsAvailable(target)).toThrow('is not a directory');
  });
});

describe('mergeJson operations', () => {
  it('replaces arrays wholesale instead of merging them index-wise', () => {
    const vfs = new VirtualFileSystem();
    vfs.writeFile('package.json', JSON.stringify({ workspaces: ['apps/*', 'packages/*'], name: 'a' }));
    applyOperations(vfs, [
      { kind: 'mergeJson', path: 'package.json', data: { workspaces: ['apps/*'] } },
    ]);
    const merged = JSON.parse(vfs.readText('package.json'));
    expect(merged.workspaces).toEqual(['apps/*']);
    expect(merged.name).toBe('a');
  });

  it('still deep-merges plain objects', () => {
    const vfs = new VirtualFileSystem();
    vfs.writeFile('package.json', JSON.stringify({ scripts: { dev: 'x' } }));
    applyOperations(vfs, [
      { kind: 'mergeJson', path: 'package.json', data: { scripts: { build: 'y' } } },
    ]);
    expect(JSON.parse(vfs.readText('package.json')).scripts).toEqual({ dev: 'x', build: 'y' });
  });
});

describe('generated docker compose', () => {
  function config(database: ProjectConfig['database']): ProjectConfig {
    return {
      projectName: 'sample-app',
      packageManager: 'pnpm',
      backend: { type: 'node', architecture: 'express-ddd' },
      database,
      frontend: {
        type: 'vue3',
        features: {
          typescript: true,
          router: true,
          stateManagement: 'pinia',
          linter: 'eslint',
          prettier: true,
          vitest: true,
          darkMode: true,
          styling: 'scss',
          i18n: true,
        },
      },
      ide: ['vscode'],
      ai: { agents: [], packages: [], mcp: false },
      offline: true,
      targetDir: '',
    };
  }

  it.each(['postgres', 'mysql'] as const)('pins admin images and omits obsolete version key (%s)', (db) => {
    const compose = generateDockerCompose(config(db));
    expect(compose).not.toBeNull();
    expect(compose).not.toContain(':latest');
    expect(compose).not.toContain("version: '3.8'");
    expect(compose).not.toContain('restart: always');
  });
});
