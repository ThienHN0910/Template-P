import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { defaultCommandRunner, type CommandRunner } from '../../installer/inspector.js';
import { buildGithubCi, buildGitlabCi } from '../composer/layers/golden-workspace/ci-quality.js';
import { buildNginxLbConf, OTEL_COLLECTOR_YAML } from '../composer/layers/golden-workspace/compose.js';
import { normalizeConfiguration } from '../configuration/normalizer.js';
import type { CiProvider, StackConfiguration } from '../configuration/schema.js';
import { generateManifest, serializeManifest } from '../manifest/manifest.js';
import { resolveCapabilities } from '../resolver/resolver.js';

export const ADDABLE_CAPABILITIES = [
  'storage/s3',
  'cache/redis',
  'email/smtp',
  'observability/otel',
  'ci/github',
  'ci/gitlab',
  'infra/lb',
] as const;

export type AddableCapability = (typeof ADDABLE_CAPABILITIES)[number];

export interface AddCapabilityOptions {
  capability: string;
  targetDir: string;
  dryRun?: boolean;
  force?: boolean;
  commandRunner?: CommandRunner;
}

export interface AddCapabilityResult {
  capability: AddableCapability;
  targetDir: string;
  dryRun: boolean;
  updatedFiles: string[];
  warnings: string[];
}

function upsertEnvKeys(content: string, updates: Record<string, string>): string {
  const lines = content.split(/\r?\n/);
  const seen = new Set<string>();
  const nextLines = lines.map((line) => {
    for (const [key, value] of Object.entries(updates)) {
      if (line.startsWith(`${key}=`)) {
        seen.add(key);
        return `${key}=${value}`;
      }
    }
    return line;
  });
  for (const [key, value] of Object.entries(updates)) {
    if (!seen.has(key)) nextLines.push(`${key}=${value}`);
  }
  return nextLines.join('\n').replace(/\n*$/, '\n');
}

function nextCiProvider(current: CiProvider | undefined, added: 'github' | 'gitlab'): CiProvider {
  if (current === 'both') return 'both';
  if (current && current !== 'none' && current !== added) return 'both';
  return added;
}

async function checkDirtyGit(targetDir: string, runner: CommandRunner): Promise<boolean> {
  try {
    const { stdout } = await runner('git', ['status', '--porcelain'], { cwd: targetDir });
    const lines = stdout
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0);
    if (lines.length === 0) return false;
    // Any tracked modification/staged change is always dirty.
    if (lines.some((line) => !line.startsWith('?? '))) return true;
    // Allow untracked files only when the repository is unborn (fresh `git init` with no HEAD yet).
    try {
      await runner('git', ['rev-parse', '--verify', 'HEAD'], { cwd: targetDir });
      return true;
    } catch {
      return false;
    }
  } catch {
    return false;
  }
}

interface PlannedWrite {
  relPath: string;
  content: string;
  guardCanonical?: string;
}

function planCapabilityWrites(
  capability: AddableCapability,
  config: StackConfiguration,
  targetDir: string,
): { nextConfig: StackConfiguration; writes: PlannedWrite[] } {
  const nextConfig: StackConfiguration = {
    ...config,
    capabilities: { ...config.capabilities },
    ci: { provider: config.ci?.provider ?? 'github' },
  };
  const isNpm = nextConfig.project.packageManager === 'npm';
  const pmRun = isNpm ? 'npm run' : 'pnpm';
  const hasFrontend = nextConfig.frontend.framework !== 'none';
  const writes: PlannedWrite[] = [];

  const envPath = path.join(targetDir, '.env.example');
  const existingEnv = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : null;

  if (capability === 'storage/s3') {
    nextConfig.capabilities.storage = 's3';
    if (existingEnv !== null) {
      writes.push({ relPath: '.env.example', content: upsertEnvKeys(existingEnv, { STORAGE_PROVIDER: 's3' }) });
    }
  } else if (capability === 'cache/redis') {
    nextConfig.capabilities.cache = 'redis';
    if (existingEnv !== null) {
      writes.push({ relPath: '.env.example', content: upsertEnvKeys(existingEnv, { CACHE_PROVIDER: 'redis' }) });
    }
  } else if (capability === 'email/smtp') {
    nextConfig.capabilities.email = 'smtp';
    if (existingEnv !== null) {
      writes.push({ relPath: '.env.example', content: upsertEnvKeys(existingEnv, { EMAIL_PROVIDER: 'smtp' }) });
    }
  } else if (capability === 'observability/otel') {
    nextConfig.capabilities.observability = 'otel';
    if (existingEnv !== null) {
      writes.push({
        relPath: '.env.example',
        content: upsertEnvKeys(existingEnv, { OTEL_EXPORTER_OTLP_ENDPOINT: 'http://localhost:4317' }),
      });
    }
    writes.push({
      relPath: 'infra/otel-collector.yaml',
      content: OTEL_COLLECTOR_YAML,
      guardCanonical: OTEL_COLLECTOR_YAML,
    });
  } else if (capability === 'ci/github') {
    nextConfig.ci = { provider: nextCiProvider(config.ci?.provider, 'github') };
    const yaml = buildGithubCi(isNpm, hasFrontend, pmRun);
    writes.push({ relPath: '.github/workflows/ci.yml', content: yaml, guardCanonical: yaml });
  } else if (capability === 'ci/gitlab') {
    nextConfig.ci = { provider: nextCiProvider(config.ci?.provider, 'gitlab') };
    const yaml = buildGitlabCi(isNpm, hasFrontend, pmRun);
    writes.push({ relPath: '.gitlab-ci.yml', content: yaml, guardCanonical: yaml });
  } else if (capability === 'infra/lb') {
    nextConfig.capabilities.loadBalancer = true;
    const conf = buildNginxLbConf(hasFrontend);
    writes.push({ relPath: 'infra/nginx/lb.conf', content: conf, guardCanonical: conf });
  }

  const resolution = resolveCapabilities(nextConfig);
  const manifest = generateManifest(resolution);
  writes.push(
    { relPath: 'template-p.config.json', content: JSON.stringify(nextConfig, null, 2) + '\n' },
    { relPath: '.template-p/manifest.json', content: serializeManifest(manifest) },
  );

  return { nextConfig, writes };
}

export async function addCapability(options: AddCapabilityOptions): Promise<AddCapabilityResult> {
  if (!(ADDABLE_CAPABILITIES as readonly string[]).includes(options.capability)) {
    throw new Error(
      `Unsupported capability "${options.capability}". Addable capabilities: ${ADDABLE_CAPABILITIES.join(', ')}.`,
    );
  }
  const capability = options.capability as AddableCapability;
  const targetDir = path.resolve(options.targetDir);
  const configPath = path.join(targetDir, 'template-p.config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error(
      `No template-p.config.json found in ${targetDir}. Run inside a Template-P project directory.`,
    );
  }

  const parsedConfig = normalizeConfiguration(JSON.parse(fs.readFileSync(configPath, 'utf8')));
  if (parsedConfig.backend.runtime !== 'dotnet' || parsedConfig.backend.architecture !== 'clean') {
    throw new Error(
      'Adding capabilities via "add" is currently only supported on Golden .NET Clean projects.',
    );
  }

  const runner = options.commandRunner ?? defaultCommandRunner;
  const warnings: string[] = [];
  const dirty = await checkDirtyGit(targetDir, runner);
  if (dirty && !options.force) {
    if (!options.dryRun) {
      throw new Error(
        'Git working tree has uncommitted changes (dirty). Commit/stash changes or re-run with --force.',
      );
    }
    warnings.push('Git working tree has uncommitted changes; apply would require --force.');
  }

  const { writes } = planCapabilityWrites(capability, parsedConfig, targetDir);

  for (const write of writes) {
    if (!write.guardCanonical) continue;
    const fullPath = path.join(targetDir, write.relPath);
    if (fs.existsSync(fullPath)) {
      const current = fs.readFileSync(fullPath, 'utf8').replace(/\r\n/g, '\n');
      const expected = write.guardCanonical.replace(/\r\n/g, '\n');
      if (current !== expected && !options.force) {
        if (!options.dryRun) {
          throw new Error(
            `Managed file "${write.relPath}" has local modifications and would be overwritten. Re-run with --force.`,
          );
        }
        warnings.push(`Managed file "${write.relPath}" was modified; overwrite requires --force.`);
      }
    }
  }

  if (!options.dryRun) {
    for (const write of writes) {
      const fullPath = path.join(targetDir, write.relPath);
      await fsp.mkdir(path.dirname(fullPath), { recursive: true });
      await fsp.writeFile(fullPath, write.content, 'utf8');
    }
  }

  return {
    capability,
    targetDir,
    dryRun: Boolean(options.dryRun),
    updatedFiles: writes.map((w) => w.relPath),
    warnings,
  };
}

export function formatAddText(result: AddCapabilityResult): string {
  const prefix = result.dryRun ? '[dry-run] Would update' : 'Updated';
  const lines = [`${prefix} workspace for capability "${result.capability}":`];
  for (const file of result.updatedFiles) {
    lines.push(`  ~ ${file}`);
  }
  for (const warning of result.warnings) {
    lines.push(`  ! ${warning}`);
  }
  return lines.join('\n');
}
