import { execFile as execFileCallback, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

const execFile = promisify(execFileCallback);
const cliPackageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cliEntry = path.join(cliPackageDir, 'bin', 'create-template.js');

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => fsp.rm(dir, { recursive: true, force: true })));
});

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function runCli(args: string[], cwd: string) {
  try {
    const res = await execFile(process.execPath, [cliEntry, ...args], {
      cwd,
      timeout: 30_000,
    });
    return { code: 0, stdout: res.stdout, stderr: res.stderr };
  } catch (error) {
    const err = error as { code?: number; stdout?: string; stderr?: string };
    return { code: err.code ?? 1, stdout: err.stdout ?? '', stderr: err.stderr ?? '' };
  }
}

describe('Ticket 06 CLI Entrypoint End-to-End (3.1.1)', () => {
  beforeAll(() => {
    const tsupEntry = path.join(cliPackageDir, 'node_modules', 'tsup', 'dist', 'cli-default.js');
    execFileSync(process.execPath, [tsupEntry], { cwd: cliPackageDir, stdio: 'pipe' });
  });

  it('prints version 3.1.1 and executes list and explain subprocesses', async () => {
    const versionRes = await runCli(['--version'], cliPackageDir);
    expect(versionRes.code).toBe(0);
    expect(versionRes.stdout.trim()).toBe('3.1.1');

    const listRes = await runCli(['list'], cliPackageDir);
    expect(listRes.code).toBe(0);
    expect(listRes.stdout).toContain('dotnet-clean-vue');
    expect(listRes.stdout).toContain('storage/s3');

    const explainRes = await runCli(['explain', 'storage/s3'], cliPackageDir);
    expect(explainRes.code).toBe(0);
    expect(explainRes.stdout).toContain('storage:provider');
    expect(explainRes.stdout).toContain('verified');
  });

  it('scaffolds with --ci both and custom thresholds, then runs doctor, add, and --ai-context', async () => {
    const root = await makeTempDir('tp-e2e-cli-');
    const createRes = await runCli(
      [
        'e2e-golden',
        '--preset',
        'dotnet-clean-react',
        '--ci',
        'both',
        '--max-file-lines',
        '320',
        '--max-fn-lines',
        '55',
        '--yes',
      ],
      root,
    );
    expect(createRes.code).toBe(0);

    const projectDir = path.join(root, 'e2e-golden');
    expect(fs.existsSync(path.join(projectDir, '.github/workflows/ci.yml'))).toBe(true);
    expect(fs.existsSync(path.join(projectDir, '.gitlab-ci.yml'))).toBe(true);

    const doctorRes = await runCli(['doctor'], projectDir);
    expect(doctorRes.code).toBe(0);
    expect(doctorRes.stdout).toContain('e2e-golden');
    expect(doctorRes.stdout).toContain('verified');

    const addRes = await runCli(['add', 'cache/redis', '--dry-run'], projectDir);
    expect(addRes.code).toBe(0);
    expect(addRes.stdout).toContain('cache/redis');

    const applyAdd = await runCli(['add', 'cache/redis'], projectDir);
    expect(applyAdd.code).toBe(0);
    expect(fs.readFileSync(path.join(projectDir, '.env.example'), 'utf8')).toContain('CACHE_PROVIDER=redis');

    const aiPreviewDir = await makeTempDir('tp-e2e-ai-');
    fs.writeFileSync(
      path.join(aiPreviewDir, 'package.json'),
      JSON.stringify({ name: 'existing-app', dependencies: { react: '^19.0.0' } }),
    );
    const aiRes = await runCli(['--ai-context', '.', '--dry-run'], aiPreviewDir);
    expect(aiRes.code).toBe(0);
    expect(aiRes.stdout).toContain('AGENTS.md');
  });

  it('exits non-zero on invalid CLI arguments and threshold violations', async () => {
    const badExplain = await runCli(['explain', 'nope/invalid'], cliPackageDir);
    expect(badExplain.code).not.toBe(0);

    const badCombo = await runCli(
      ['bad-app', '--preset', 'dotnet-clean-vue', '--backend', 'node'],
      cliPackageDir,
    );
    expect(badCombo.code).not.toBe(0);

    const badThreshold = await runCli(
      ['bad-threshold', '--preset', 'dotnet-clean-api', '--max-fn-lines', '5', '--dry-run'],
      cliPackageDir,
    );
    expect(badThreshold.code).not.toBe(0);
  });
});
