import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildAiContextFiles,
  detectAiContextStack,
  installAiContext,
} from '../src/ai-context.js';
import { MCP_SERVER_VERSIONS } from '../src/versions.js';
import { scaffoldStack } from '../src/engine/scaffolder.js';
import { BUILTIN_PRESETS } from '../src/engine/configuration/presets.js';

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

async function makeProject(files: Record<string, string> = {}): Promise<string> {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'template-p-ai-context-'));
  temporaryDirectories.push(dir);
  for (const [relative, content] of Object.entries(files)) {
    const full = path.join(dir, relative);
    await fsp.mkdir(path.dirname(full), { recursive: true });
    await fsp.writeFile(full, content, 'utf8');
  }
  return dir;
}

const EXPECTED_FILES = [
  'AGENTS.md',
  'CLAUDE.md',
  '.cursor/rules/project.mdc',
  '.github/copilot-instructions.md',
  '.mcp.json',
  '.agents/README.md',
  '.agents/skills/verify-before-done/SKILL.md',
  '.agents/skills/add-api-endpoint/SKILL.md',
  '.agents/skills/add-frontend-page/SKILL.md',
  '.agents/skills/database-change/SKILL.md',
  '.agents/skills/write-tests/SKILL.md',
  '.agents/skills/review-diff/SKILL.md',
];

describe('--ai-context bundle', () => {
  it('installs the curated bundle into an existing project', async () => {
    const dir = await makeProject({
      'package.json': JSON.stringify({ name: 'existing-app', dependencies: { vue: '^3.5.0' } }),
      'src/main.ts': 'export {};\n',
    });

    const result = installAiContext(dir);

    expect(result.written.sort()).toEqual([...EXPECTED_FILES].sort());
    expect(result.skipped).toEqual([]);
    expect(result.stack.frontend).toBe('vue');
    expect(result.stack.golden).toBe(false);
    for (const file of EXPECTED_FILES) {
      expect(fs.existsSync(path.join(dir, file)), file).toBe(true);
    }
    // Existing project files are untouched.
    expect(fs.readFileSync(path.join(dir, 'src/main.ts'), 'utf8')).toBe('export {};\n');
    // Skills are a curated subset, not dozens of fetched folders.
    expect(fs.readdirSync(path.join(dir, '.agents/skills'))).toHaveLength(6);
  });

  it('never overwrites existing files without --force, and reports skips', async () => {
    const dir = await makeProject({
      'package.json': JSON.stringify({ name: 'existing-app' }),
      'AGENTS.md': '# My own guide\n',
      '.mcp.json': '{"mcpServers":{}}\n',
    });

    const result = installAiContext(dir);

    expect(result.skipped.sort()).toEqual(['.mcp.json', 'AGENTS.md']);
    expect(result.written).not.toContain('AGENTS.md');
    expect(fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8')).toBe('# My own guide\n');
    expect(fs.readFileSync(path.join(dir, '.mcp.json'), 'utf8')).toBe('{"mcpServers":{}}\n');
  });

  it('--force overwrites existing AI-context files', async () => {
    const dir = await makeProject({
      'package.json': JSON.stringify({ name: 'existing-app' }),
      'AGENTS.md': '# My own guide\n',
    });

    const result = installAiContext(dir, { force: true });

    expect(result.skipped).toEqual([]);
    expect(fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8')).toContain('Agent Guide');
  });

  it('dry-run reports writes/skips without touching disk', async () => {
    const dir = await makeProject({
      'package.json': JSON.stringify({ name: 'existing-app' }),
      'CLAUDE.md': '# mine\n',
    });

    const result = installAiContext(dir, { dryRun: true });

    expect(result.dryRun).toBe(true);
    expect(result.skipped).toEqual(['CLAUDE.md']);
    expect(result.written).toContain('AGENTS.md');
    expect(fs.existsSync(path.join(dir, 'AGENTS.md'))).toBe(false);
    expect(fs.existsSync(path.join(dir, '.agents'))).toBe(false);
  });

  it('rejects missing, file, and symlinked targets', async () => {
    const dir = await makeProject({ 'file.txt': 'x' });
    expect(() => installAiContext(path.join(dir, 'nope'))).toThrow('does not exist');
    expect(() => installAiContext(path.join(dir, 'file.txt'))).toThrow('not a directory');

    const link = path.join(dir, 'link');
    fs.symlinkSync(dir, link, 'dir');
    expect(() => installAiContext(link)).toThrow('symbolic link');
  });

  it('never writes through a symlinked destination file, even with --force', async () => {
    const dir = await makeProject({
      'package.json': JSON.stringify({ name: 'existing-app' }),
      'elsewhere.md': '# elsewhere\n',
    });
    fs.symlinkSync(path.join(dir, 'elsewhere.md'), path.join(dir, 'AGENTS.md'));

    const result = installAiContext(dir, { force: true });

    expect(result.skipped).toContain('AGENTS.md');
    expect(fs.readFileSync(path.join(dir, 'elsewhere.md'), 'utf8')).toBe('# elsewhere\n');
  });

  it('pins MCP server versions and keeps credentials out of .mcp.json', () => {
    const files = buildAiContextFiles({
      projectName: 'demo',
      frontend: 'vue',
      database: 'postgresql',
      packageManager: 'pnpm',
      golden: true,
    });
    const mcp = files.find((f) => f.path === '.mcp.json');
    expect(mcp).toBeDefined();
    const parsed = JSON.parse(mcp!.content);
    const args = Object.values(parsed.mcpServers).flatMap(
      (server) => (server as { args: string[] }).args,
    );
    // Every npx-fetched server is pinned to an exact version.
    for (const arg of args.filter((a) => a.includes('mcp') || a.includes('server-'))) {
      expect(arg).toMatch(/@\d+\.\d+\.\d+$/);
    }
    expect(mcp!.content).toContain(
      `@modelcontextprotocol/server-filesystem@${MCP_SERVER_VERSIONS['@modelcontextprotocol/server-filesystem']}`,
    );
    expect(mcp!.content).toContain('${DATABASE_URL}');
    expect(mcp!.content).not.toMatch(/postgres(ql)?:\/\/[^$]/);
    // Prettier-default JSON style: short args arrays stay on one line so
    // the generated project's root format:check passes on fresh scaffold.
    expect(mcp!.content).toContain(
      `"args": ["-y", "@modelcontextprotocol/server-filesystem@${MCP_SERVER_VERSIONS['@modelcontextprotocol/server-filesystem']}", "./"],`,
    );
    expect(mcp!.content).toContain(
      `"args": ["-y", "chrome-devtools-mcp@${MCP_SERVER_VERSIONS['chrome-devtools-mcp']}"],`,
    );
  });

  it('detects a golden Template-P project from template-p.config.json', async () => {
    const dir = await makeProject({
      'template-p.config.json': JSON.stringify({
        project: { name: 'golden-app', packageManager: 'pnpm' },
        backend: { runtime: 'dotnet', architecture: 'clean' },
        persistence: { database: 'postgresql' },
        frontend: { framework: 'react' },
      }),
    });

    const stack = detectAiContextStack(dir);
    expect(stack).toEqual({
      projectName: 'golden-app',
      frontend: 'react',
      database: 'postgresql',
      packageManager: 'pnpm',
      golden: true,
    });

    const result = installAiContext(dir);
    const agents = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
    expect(agents).toContain('.NET 10 API (clean architecture)');
    expect(agents).toContain('React + Vite');
    expect(agents).toContain('/api/v1/auth/login');
    expect(result.written).toContain('.mcp.json');
  });
});

describe('golden preset AI bundle', () => {
  it('dotnet-clean-vue ships skills, MCP, and per-tool pointers', async () => {
    const dir = await makeProject();
    const target = path.join(dir, 'app');
    await scaffoldStack(structuredClone(BUILTIN_PRESETS['dotnet-clean-vue']), target);

    for (const file of EXPECTED_FILES) {
      expect(fs.existsSync(path.join(target, file)), file).toBe(true);
    }
    const agents = fs.readFileSync(path.join(target, 'AGENTS.md'), 'utf8');
    expect(agents).toContain('Vue 3 + Vite');
    expect(fs.readdirSync(path.join(target, '.agents/skills'))).toHaveLength(6);
  });

  it('--no-ai (aiContext: false) omits the whole bundle from golden presets', async () => {
    const dir = await makeProject();
    const target = path.join(dir, 'app');
    await scaffoldStack(structuredClone(BUILTIN_PRESETS['dotnet-clean-api']), target, {
      aiContext: false,
    });

    for (const file of EXPECTED_FILES) {
      expect(fs.existsSync(path.join(target, file)), file).toBe(false);
    }
  });
});
