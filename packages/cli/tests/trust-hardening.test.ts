import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createInstallerCommand,
  formatInstallerCommand,
} from '../src/installer/installer-command.js';
import { inspectEnvironment } from '../src/installer/inspector.js';
import { installDynamicSkills } from '../src/scaffolder/dynamic-skills.js';
import { scaffoldHybridFrontend } from '../src/scaffolder/hybrid-frontend.js';
import { getTemplatesDir } from '../src/scaffolder/orchestrator.js';
import { ProjectConfig } from '../src/types.js';
import {
  pinnedNpxSpec,
  UPSTREAM_PACKAGE_VERSIONS,
  upstreamFallbackWarning,
} from '../src/upstream.js';

const temporaryDirectories: string[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

function listSourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listSourceFiles(full) : [full];
  });
}

function offlineConfig(targetDir: string): ProjectConfig {
  return {
    projectName: 'sample-app',
    packageManager: 'pnpm',
    backend: { type: 'node', architecture: 'express-ddd' },
    database: 'postgres',
    frontend: {
      type: 'vue3',
      features: {
        typescript: true,
        router: true,
        stateManagement: 'pinia',
        linter: 'eslint',
        prettier: true,
        vitest: false,
        darkMode: true,
        styling: 'scss',
        i18n: true,
      },
    },
    ide: ['vscode'],
    ai: { enabled: true, agents: ['gemini'], packages: ['mattpocock/skills'], mcp: false },
    offline: true,
    targetDir,
  };
}

describe('pinned upstream packages', () => {
  it('pins exact versions for every upstream package invoked through npx', () => {
    expect(UPSTREAM_PACKAGE_VERSIONS).toEqual({
      'create-vue': '3.20261210.1',
      'create-next-app': '16.5.1',
      skills: '1.10.1',
    });
    for (const [pkg, version] of Object.entries(UPSTREAM_PACKAGE_VERSIONS)) {
      expect(version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(pinnedNpxSpec(pkg as keyof typeof UPSTREAM_PACKAGE_VERSIONS)).toBe(
        `${pkg}@${version}`
      );
    }
  });

  it('has no floating latest tag or shell execution left in CLI source', () => {
    const srcDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
    for (const file of listSourceFiles(srcDir).filter((f) => f.endsWith('.ts'))) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, file).not.toContain('@latest');
      expect(content, file).not.toMatch(/shell\s*:\s*true/);
    }
  });

  it('builds fallback warnings that name the generator and the fallback', () => {
    expect(
      upstreamFallbackWarning(
        pinnedNpxSpec('create-vue'),
        'offline',
        'using the bundled vue3-vite template instead'
      )
    ).toContain('create-vue@3.20261210.1');
    expect(
      upstreamFallbackWarning(
        pinnedNpxSpec('create-next-app'),
        'failed',
        'using the bundled nextjs-app template instead'
      )
    ).toMatch(/create-next-app@16\.5\.1 failed.*bundled nextjs-app/);
  });

  it('warns loudly when offline mode skips the Vue upstream generator', async () => {
    const targetDir = fs.mkdtempSync(path.join(os.tmpdir(), 'template-p-offline-vue-'));
    temporaryDirectories.push(targetDir);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await scaffoldHybridFrontend(
      offlineConfig(targetDir),
      getTemplatesDir(),
      '3000'
    );

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('offline mode, skipping upstream generator create-vue@')
    );
    expect(fs.existsSync(path.join(targetDir, 'apps', 'frontend', 'package.json'))).toBe(true);
  });

  it('fails loudly instead of silently scaffolding without a bundled template', async () => {
    const targetDir = fs.mkdtempSync(path.join(os.tmpdir(), 'template-p-missing-template-'));
    temporaryDirectories.push(targetDir);
    const emptyTemplatesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'template-p-empty-'));
    temporaryDirectories.push(emptyTemplatesDir);
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(
      scaffoldHybridFrontend(offlineConfig(targetDir), emptyTemplatesDir, '3000')
    ).rejects.toThrow('Bundled frontend template not found');
  });

  it('warns loudly when offline mode skips dynamic skill downloads', async () => {
    const targetDir = fs.mkdtempSync(path.join(os.tmpdir(), 'template-p-offline-skills-'));
    temporaryDirectories.push(targetDir);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await installDynamicSkills(
      offlineConfig(targetDir),
      getTemplatesDir()
    );

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('offline mode, skipping upstream generator skills@')
    );
  });
});

describe('allowlisted installer commands', () => {
  it('accepts the winget, brew, and sudo apt installers the CLI offers', () => {
    expect(
      formatInstallerCommand(
        createInstallerCommand([
          { file: 'sudo', args: ['apt', 'update'] },
          { file: 'sudo', args: ['apt', 'install', '-y', 'nodejs', 'npm'] },
        ])
      )
    ).toBe('sudo apt update && sudo apt install -y nodejs npm');
    expect(() =>
      createInstallerCommand([{ file: 'winget', args: ['install', 'OpenJS.NodeJS.LTS'] }])
    ).not.toThrow();
    expect(() =>
      createInstallerCommand([{ file: 'brew', args: ['install', 'python@3.11'] }])
    ).not.toThrow();
  });

  it('rejects non-allowlisted executables and subcommands', () => {
    expect(() =>
      createInstallerCommand([{ file: 'curl', args: ['https://example.com/install.sh'] }])
    ).toThrow('not allowlisted');
    expect(() =>
      createInstallerCommand([{ file: 'sudo', args: ['rm', '-rf', '/'] }])
    ).toThrow('sudo apt');
    expect(() =>
      createInstallerCommand([{ file: 'winget', args: ['uninstall', 'OpenJS.NodeJS.LTS'] }])
    ).toThrow('winget install');
    expect(() =>
      createInstallerCommand([{ file: 'brew', args: ['install', 'node;rm'] }])
    ).toThrow('not allowed');
  });

  it('inspectEnvironment only offers structured allowlisted installer commands', async () => {
    const results = await inspectEnvironment('dotnet');
    const dotnet = results.find((result) => result.tool === 'dotnet');
    expect(dotnet).toBeDefined();
    expect(dotnet?.installerCommand.linux.steps).toEqual([
      { file: 'sudo', args: ['apt', 'update'] },
      { file: 'sudo', args: ['apt', 'install', '-y', 'dotnet-sdk-10.0'] },
    ]);
    expect(formatInstallerCommand(dotnet!.installerCommand.win32)).toContain(
      'winget install Microsoft.DotNet.SDK.10'
    );
  });
});
