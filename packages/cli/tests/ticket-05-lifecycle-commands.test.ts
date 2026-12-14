import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { dispatchCli, type CliOutput } from '../src/cli-dispatcher.js';
import type { CommandRunner } from '../src/installer/inspector.js';

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => fsp.rm(dir, { recursive: true, force: true })));
});

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createMemoryOutput() {
  const lines: string[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];
  const output: CliOutput = {
    intro: (m) => lines.push(m),
    outro: (m) => lines.push(m),
    info: (m) => lines.push(m),
    warn: (m) => warnings.push(m),
    error: (m) => errors.push(m),
    note: (m) => lines.push(m),
    line: (m) => lines.push(m),
    clear: () => {},
  };
  return { output, lines, warnings, errors };
}

describe('Ticket 05 CLI Lifecycle Commands (list, explain, doctor, add)', () => {
  it('lists presets and capabilities with honest support tiers via dispatchCli list', async () => {
    const { output, lines } = createMemoryOutput();
    const res = await dispatchCli(['node', 'create-template', 'list'], {
      isTTY: false,
      output,
    });

    expect(res.action).toBe('list');
    const text = lines.join('\n');
    expect(text).toContain('dotnet-clean-react');
    expect(text).toContain('verified');
    expect(text).toContain('node-fastify-clean-vue');
    expect(text).toContain('experimental');
    expect(text).toContain('storage/s3');
    expect(text).toContain('infra/lb');
  });

  it('explains capability metadata, dependencies, and requirements via dispatchCli explain', async () => {
    const { output, lines } = createMemoryOutput();
    const res = await dispatchCli(['node', 'create-template', 'explain', 'backend/aspnet-core'], {
      isTTY: false,
      output,
    });

    expect(res.action).toBe('explain');
    const text = lines.join('\n');
    expect(text).toContain('backend/aspnet-core');
    expect(text).toContain('verified');
    expect(text).toContain('runtime/dotnet');
    expect(text).toContain('runtime:dotnet');

    await expect(
      dispatchCli(['node', 'create-template', 'explain', 'does/not-exist'], {
        isTTY: false,
        output,
      }),
    ).rejects.toThrow(/unknown capability/i);
  });

  it('inspects host runtimes and optional project manifest in read-only doctor mode', async () => {
    const root = await makeTempDir('tp-doctor-');
    const silent = createMemoryOutput().output;
    const scaffoldRes = await dispatchCli(
      ['node', 'create-template', 'doctor-demo', '--preset', 'dotnet-clean-api', '--yes'],
      { cwd: root, isTTY: false, output: silent },
    );
    const projectDir = scaffoldRes.targetDir!;
    const beforeManifest = fs.readFileSync(path.join(projectDir, '.template-p/manifest.json'), 'utf8');

    const fakeRunner: CommandRunner = async (file, args) => {
      if (file === 'dotnet') return { stdout: '10.0.100\n' };
      if (file === 'node') return { stdout: 'v22.14.0\n' };
      if (file === 'python' || file === 'python3') return { stdout: 'Python 3.13.2\n' };
      if (file === 'git') return { stdout: 'git version 2.47.0\n' };
      if (file === 'docker') throw new Error('not installed');
      return { stdout: '' };
    };

    const { output, lines } = createMemoryOutput();
    const res = await dispatchCli(['node', 'create-template', 'doctor'], {
      cwd: projectDir,
      isTTY: false,
      output,
      commandRunner: fakeRunner,
    });

    expect(res.action).toBe('doctor');
    const text = lines.join('\n');
    expect(text).toContain('dotnet');
    expect(text).toContain('10.0.100');
    expect(text).toContain('node');
    expect(text).toContain('v22.14.0');
    expect(text).toContain('python');
    expect(text).toContain('git');
    expect(text).toContain('docker');
    expect(text).toContain('doctor-demo');
    expect(text).toContain('verified');
    expect(fs.readFileSync(path.join(projectDir, '.template-p/manifest.json'), 'utf8')).toBe(
      beforeManifest,
    );
  });

  it('supports add <capability> with --dry-run, dirty-git protection, modified-file guard, and manifest updates', async () => {
    const root = await makeTempDir('tp-add-');
    const silent = createMemoryOutput().output;
    const scaffoldRes = await dispatchCli(
      ['node', 'create-template', 'add-demo', '--preset', 'dotnet-clean-react', '--ci', 'none', '--yes'],
      { cwd: root, isTTY: false, output: silent },
    );
    const projectDir = scaffoldRes.targetDir!;

    const cleanGitRunner: CommandRunner = async (file, args) => {
      if (file === 'git' && args[0] === 'status') return { stdout: '' };
      return { stdout: '' };
    };
    const dirtyGitRunner: CommandRunner = async (file, args) => {
      if (file === 'git' && args[0] === 'status') return { stdout: ' M README.md\n' };
      return { stdout: '' };
    };

    // 1. Dry-run previews without modifying files
    const dryOut = createMemoryOutput();
    const dryRes = await dispatchCli(
      ['node', 'create-template', 'add', 'storage/s3', '--dry-run'],
      { cwd: projectDir, isTTY: false, output: dryOut.output, commandRunner: cleanGitRunner },
    );
    expect(dryRes.action).toBe('add');
    expect(fs.readFileSync(path.join(projectDir, '.env.example'), 'utf8')).toContain('STORAGE_PROVIDER=local');

    // 2. Dirty git tree refuses unless --force
    await expect(
      dispatchCli(['node', 'create-template', 'add', 'storage/s3'], {
        cwd: projectDir,
        isTTY: false,
        output: silent,
        commandRunner: dirtyGitRunner,
      }),
    ).rejects.toThrow(/dirty|uncommitted|force/i);

    // 3. Clean apply adds storage/s3 and ci/gitlab cleanly
    await dispatchCli(['node', 'create-template', 'add', 'storage/s3'], {
      cwd: projectDir,
      isTTY: false,
      output: silent,
      commandRunner: cleanGitRunner,
    });
    expect(fs.readFileSync(path.join(projectDir, '.env.example'), 'utf8')).toContain('STORAGE_PROVIDER=s3');
    const updatedCfg = JSON.parse(fs.readFileSync(path.join(projectDir, 'template-p.config.json'), 'utf8'));
    expect(updatedCfg.capabilities.storage).toBe('s3');
    const updatedManifest = JSON.parse(
      fs.readFileSync(path.join(projectDir, '.template-p/manifest.json'), 'utf8'),
    );
    expect(updatedManifest.capabilities).toContain('storage/s3');

    await dispatchCli(['node', 'create-template', 'add', 'ci/gitlab'], {
      cwd: projectDir,
      isTTY: false,
      output: silent,
      commandRunner: cleanGitRunner,
    });
    expect(fs.existsSync(path.join(projectDir, '.gitlab-ci.yml'))).toBe(true);

    // 4. Modified managed file blocks overwrite unless --force
    fs.writeFileSync(path.join(projectDir, '.gitlab-ci.yml'), '# user customized pipeline\n', 'utf8');
    await expect(
      dispatchCli(['node', 'create-template', 'add', 'ci/gitlab'], {
        cwd: projectDir,
        isTTY: false,
        output: silent,
        commandRunner: cleanGitRunner,
      }),
    ).rejects.toThrow(/modified|overwrite|force/i);

    // 5. --force succeeds even with dirty git / modified file
    await dispatchCli(['node', 'create-template', 'add', 'ci/gitlab', '--force'], {
      cwd: projectDir,
      isTTY: false,
      output: silent,
      commandRunner: dirtyGitRunner,
    });
    expect(fs.readFileSync(path.join(projectDir, '.gitlab-ci.yml'), 'utf8')).toContain('dotnet test');

    // 6. Add cache/redis, email/smtp, observability/otel, ci/github, infra/lb
    for (const cap of ['cache/redis', 'email/smtp', 'observability/otel', 'ci/github', 'infra/lb']) {
      await dispatchCli(['node', 'create-template', 'add', cap], {
        cwd: projectDir,
        isTTY: false,
        output: silent,
        commandRunner: cleanGitRunner,
      });
    }
    const envAfterAll = fs.readFileSync(path.join(projectDir, '.env.example'), 'utf8');
    expect(envAfterAll).toContain('CACHE_PROVIDER=redis');
    expect(envAfterAll).toContain('EMAIL_PROVIDER=smtp');
    expect(envAfterAll).toContain('OTEL_ENABLED=true');
    expect(envAfterAll).toContain('OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317');
    expect(envAfterAll).toContain('STORAGE_FORCE_PATH_STYLE=true');
    expect(fs.existsSync(path.join(projectDir, '.github/workflows/ci.yml'))).toBe(true);
    expect(fs.existsSync(path.join(projectDir, 'infra/nginx/lb.conf'))).toBe(true);

    const finalManifest = JSON.parse(
      fs.readFileSync(path.join(projectDir, '.template-p/manifest.json'), 'utf8'),
    );
    expect(finalManifest.capabilities).toEqual(
      expect.arrayContaining([
        'storage/s3',
        'cache/redis',
        'email/smtp',
        'observability/otel',
        'ci/github',
        'ci/gitlab',
        'infra/lb',
      ]),
    );

    // 7. Rejects unknown capability and non-golden presets
    await expect(
      dispatchCli(['node', 'create-template', 'add', 'unknown/cap'], {
        cwd: projectDir,
        isTTY: false,
        output: silent,
        commandRunner: cleanGitRunner,
      }),
    ).rejects.toThrow(/unsupported capability/i);

    const expRoot = await makeTempDir('tp-add-exp-');
    const expRes = await dispatchCli(
      ['node', 'create-template', 'exp-app', '--preset', 'node-fastify-clean-vue', '--yes'],
      { cwd: expRoot, isTTY: false, output: silent },
    );
    await expect(
      dispatchCli(['node', 'create-template', 'add', 'storage/s3'], {
        cwd: expRes.targetDir!,
        isTTY: false,
        output: silent,
        commandRunner: cleanGitRunner,
      }),
    ).rejects.toThrow(/golden .net clean/i);
  });
});
