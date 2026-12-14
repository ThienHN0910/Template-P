import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { dispatchCli, type CliOutput } from '../src/cli-dispatcher.js';
import { BUILTIN_PRESETS, executeDryRun, scaffoldStack } from '../src/engine/index.js';
import type { StackConfiguration } from '../src/engine/configuration/schema.js';

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => fsp.rm(dir, { recursive: true, force: true })));
});

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createSilentOutput(): CliOutput {
  return {
    intro: () => {},
    outro: () => {},
    info: () => {},
    warn: () => {},
    error: () => {},
    note: () => {},
    line: () => {},
    clear: () => {},
  };
}

describe('Ticket 04 Multi-CI, Quality Gates, and Compose Profiles', () => {
  it('accepts --ci, --max-file-lines, and --max-fn-lines in dry-run and scaffold', async () => {
    const planBoth = executeDryRun({
      preset: 'dotnet-clean-react',
      name: 'ci-both-app',
      ci: 'both',
      maxFileLines: 280,
      maxFnLines: 45,
    });
    expect(planBoth.filesToCreate).toContain('.github/workflows/ci.yml');
    expect(planBoth.filesToCreate).toContain('.gitlab-ci.yml');
    expect(planBoth.filesToCreate).toContain('scripts/check-quality-gates.mjs');
    expect(planBoth.filesToCreate).toContain('infra/nginx/lb.conf');
    expect(planBoth.filesToCreate).toContain('infra/compose.lb.yaml');
    expect(planBoth.filesToCreate).toContain('infra/otel-collector.yaml');

    const root = await makeTempDir('tp-ticket04-cli-');
    const result = await dispatchCli(
      [
        'node',
        'create-template',
        'gitlab-app',
        '--preset',
        'dotnet-clean-vue',
        '--ci',
        'gitlab',
        '--max-file-lines',
        '300',
        '--max-fn-lines',
        '50',
        '--yes',
      ],
      {
        cwd: root,
        isTTY: false,
        output: createSilentOutput(),
      },
    );

    expect(result.action).toBe('preset');
    const target = result.targetDir!;
    expect(fs.existsSync(path.join(target, '.gitlab-ci.yml'))).toBe(true);
    expect(fs.existsSync(path.join(target, '.github/workflows/ci.yml'))).toBe(false);

    const savedConfig = JSON.parse(fs.readFileSync(path.join(target, 'template-p.config.json'), 'utf8'));
    expect(savedConfig.ci).toEqual({ provider: 'gitlab' });
    expect(savedConfig.qualityGate).toEqual({ maxFileLines: 300, maxFnLines: 50 });

    const eslintConfig = fs.readFileSync(path.join(target, 'apps/frontend/eslint.config.js'), 'utf8');
    expect(eslintConfig).toContain('max: 300');
    expect(eslintConfig).toContain('max: 50');

    const gitlabCi = fs.readFileSync(path.join(target, '.gitlab-ci.yml'), 'utf8');
    expect(gitlabCi).toContain('dotnet test');
    expect(gitlabCi).toContain('check-quality-gates.mjs');
  });

  it('supports --ci none by omitting CI workflow files and rejects invalid thresholds', async () => {
    const planNone = executeDryRun({
      preset: 'dotnet-clean-api',
      name: 'no-ci-app',
      ci: 'none',
    });
    expect(planNone.filesToCreate).not.toContain('.github/workflows/ci.yml');
    expect(planNone.filesToCreate).not.toContain('.gitlab-ci.yml');
    expect(planNone.filesToCreate).toContain('scripts/check-quality-gates.mjs');

    await expect(
      dispatchCli(
        [
          'node',
          'create-template',
          'bad-threshold',
          '--preset',
          'dotnet-clean-react',
          '--max-fn-lines',
          '5',
          '--dry-run',
        ],
        { isTTY: false, output: createSilentOutput() },
      ),
    ).rejects.toThrow(/max-fn-lines|maxFnLines/i);
  });

  it('emits GitHub workflow with quality:check and Compose opt-in profiles plus Nginx LB', async () => {
    const root = await makeTempDir('tp-ticket04-compose-');
    const target = path.join(root, 'golden-compose');
    const config: StackConfiguration = {
      ...structuredClone(BUILTIN_PRESETS['dotnet-clean-react']),
      project: { name: 'golden-compose', packageManager: 'pnpm' },
      ci: { provider: 'github' },
      qualityGate: { maxFileLines: 350, maxFnLines: 60 },
    };

    await scaffoldStack(config, target);

    const ghCi = fs.readFileSync(path.join(target, '.github/workflows/ci.yml'), 'utf8');
    expect(ghCi).toContain('quality-gate:');
    expect(ghCi).toContain('check-quality-gates.mjs');
    expect(ghCi).not.toMatch(/^\s+cache:\s+(?:pnpm|npm)\b/m);

    const compose = fs.readFileSync(path.join(target, 'infra/compose.yaml'), 'utf8');
    expect(compose).toContain('profiles: ["storage"]');
    expect(compose).toContain('profiles: ["cache"]');
    expect(compose).toContain('profiles: ["email"]');
    expect(compose).toContain('profiles: ["otel"]');
    expect(compose).toContain('profiles: ["lb"]');
    expect(compose).toContain('minio:');
    expect(compose).toContain('redis:');
    expect(compose).toContain('mailpit:');
    expect(compose).toContain('otel-collector:');
    expect(compose).toContain('nginx-lb:');
    expect(compose).toContain('http://localhost:5000/api/health');
    expect(compose).toContain('http://localhost:9000/minio/health/live');

    const dockerfile = fs.readFileSync(path.join(target, 'apps/backend/Dockerfile'), 'utf8');
    expect(dockerfile).toContain('curl');

    const lbConf = fs.readFileSync(path.join(target, 'infra/nginx/lb.conf'), 'utf8');
    expect(lbConf).toContain('upstream backend_upstream');
    expect(lbConf).toContain('server backend:5000;');
    expect(lbConf).toContain('proxy_pass http://backend_upstream');

    const otelConf = fs.readFileSync(path.join(target, 'infra/otel-collector.yaml'), 'utf8');
    expect(otelConf).toContain('receivers:');
    expect(otelConf).toContain('otlp:');
  });

  it('passes scripts/check-quality-gates.mjs on freshly scaffolded golden React and Vue projects', async () => {
    for (const presetName of ['dotnet-clean-react', 'dotnet-clean-vue'] as const) {
      const root = await makeTempDir(`tp-ticket04-qg-${presetName}-`);
      const target = path.join(root, 'app');
      await scaffoldStack(structuredClone(BUILTIN_PRESETS[presetName]), target);
      const output = execFileSync(process.execPath, ['scripts/check-quality-gates.mjs'], {
        cwd: target,
        encoding: 'utf8',
      });
      expect(output).toContain('Quality gate passed');
    }
  });
});
