import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { scaffoldStack } from '../src/engine/scaffolder.js';
import { BUILTIN_PRESETS } from '../src/engine/configuration/presets.js';
import { CLI_VERSION } from '../src/version.js';

async function scaffoldPreset(name: string): Promise<string> {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), `template-p-${name}-`));
  const target = path.join(dir, 'app');
  await scaffoldStack(BUILTIN_PRESETS[name], target);
  return target;
}

function readJson(file: string): any {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

describe('Preset output is runnable', () => {
  it('node preset has a backend entry, workspace file, and no dotnet scripts', async () => {
    const target = await scaffoldPreset('node-fastify-clean-vue');
    expect(fs.existsSync(path.join(target, 'apps/backend/src/server.ts'))).toBe(true);
    expect(fs.existsSync(path.join(target, 'pnpm-workspace.yaml'))).toBe(true);
    // pnpm 11 strictDepBuilds fails install when a dependency build
    // script is unreviewed; the Prisma stack ships three of them.
    const workspaceYaml = fs.readFileSync(path.join(target, 'pnpm-workspace.yaml'), 'utf8');
    expect(workspaceYaml).toContain('  prisma: true');
    expect(workspaceYaml).toContain("  '@prisma/engines': true");
    expect(workspaceYaml).toContain("  '@prisma/client': false");
    const backendPkg = readJson(path.join(target, 'apps/backend/package.json'));
    expect(backendPkg.name).toBe('@project/backend');
    expect(backendPkg.scripts.dev).toContain('tsx');
    expect(backendPkg.dependencies.fastify).toBeDefined();
    expect(backendPkg.dependencies['@prisma/client']).toBeDefined();
    const rootPkg = readJson(path.join(target, 'package.json'));
    expect(JSON.stringify(rootPkg.scripts)).not.toContain('dotnet');
    expect(rootPkg.scripts['dev:backend']).toContain('@project/backend');
    const env = fs.readFileSync(path.join(target, '.env.example'), 'utf8');
    expect(env).toContain('DATABASE_URL=postgresql://');
    expect(env).not.toContain('CONNECTION_STRING');
  });

  it('fastapi preset has an app entry, requirements, and npm-safe workspace deps', async () => {
    const target = await scaffoldPreset('fastapi-modular-react');
    expect(fs.existsSync(path.join(target, 'apps/backend/app/main.py'))).toBe(true);
    const requirements = fs.readFileSync(path.join(target, 'apps/backend/requirements.txt'), 'utf8');
    expect(requirements).toContain('fastapi');
    expect(requirements).toContain('uvicorn');
    const rootPkg = readJson(path.join(target, 'package.json'));
    expect(rootPkg.workspaces).toEqual(['apps/*', 'packages/*']);
    expect(JSON.stringify(rootPkg.scripts)).not.toContain('dotnet');
    expect(rootPkg.scripts['dev:backend']).toContain('uvicorn');
    const frontendPkg = readJson(path.join(target, 'apps/frontend/package.json'));
    // npm does not support the workspace: protocol.
    expect(frontendPkg.dependencies['@project/api-client']).toBe('*');
    const readme = fs.readFileSync(path.join(target, 'README.md'), 'utf8');
    expect(readme).toContain('npm install');
    expect(readme).toContain('requirements.txt');
  });

  it('dotnet api-only preset dev script runs the API directly', async () => {
    const target = await scaffoldPreset('dotnet-clean-api');
    const rootPkg = readJson(path.join(target, 'package.json'));
    expect(rootPkg.scripts.dev).toContain('dotnet run');
    expect(rootPkg.scripts['dev:frontend']).toBeUndefined();
    const env = fs.readFileSync(path.join(target, '.env.example'), 'utf8');
    expect(env).toContain('CONNECTION_STRING=');
  });

  it('every preset generates valid JSON package manifests', async () => {
    for (const name of Object.keys(BUILTIN_PRESETS)) {
      const target = await scaffoldPreset(name);
      const manifests = ['package.json', 'template-p.config.json'].map((f) => path.join(target, f));
      for (const manifest of manifests) {
        expect(() => readJson(manifest), `${name}: ${manifest}`).not.toThrow();
      }
    }
  });
});

describe('Publish readiness', () => {
  it('CLI_VERSION matches package.json and LICENSE ships in the tarball', () => {
    const pkg = readJson(path.resolve('package.json'));
    expect(CLI_VERSION).toBe(pkg.version);
    expect(pkg.files).toContain('LICENSE');
    expect(fs.existsSync(path.resolve('LICENSE'))).toBe(true);
    expect(fs.readFileSync(path.resolve('LICENSE'), 'utf8')).toContain('MIT License');
  });
});
