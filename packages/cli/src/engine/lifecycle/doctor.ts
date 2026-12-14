import fs from 'node:fs';
import path from 'node:path';
import {
  checkCommand,
  defaultCommandRunner,
  type CommandRunner,
} from '../../installer/inspector.js';
import type { ProjectManifest } from '../manifest/types.js';

export interface DoctorToolCheck {
  tool: 'dotnet' | 'node' | 'python' | 'git' | 'docker';
  installed: boolean;
  version?: string;
  minVersion?: string;
  meetsMinimum: boolean;
  optional?: boolean;
}

export interface DoctorManifestCheck {
  found: boolean;
  valid: boolean;
  projectName?: string;
  supportTier?: string;
  capabilities?: string[];
  error?: string;
}

export interface DoctorReport {
  tools: DoctorToolCheck[];
  projectManifest: DoctorManifestCheck;
}

function parseVersionTuple(raw?: string): [number, number, number] | null {
  if (!raw) return null;
  const match = raw.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
}

function meetsSemver(raw: string | undefined, min: [number, number, number]): boolean {
  const parsed = parseVersionTuple(raw);
  if (!parsed) return false;
  for (let i = 0; i < 3; i += 1) {
    if (parsed[i] > min[i]) return true;
    if (parsed[i] < min[i]) return false;
  }
  return true;
}

function inspectProjectManifest(cwd: string): DoctorManifestCheck {
  const manifestPath = path.join(cwd, '.template-p', 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    return { found: false, valid: true };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Partial<ProjectManifest>;
    if (!parsed.projectName || !parsed.supportTier || !Array.isArray(parsed.capabilities)) {
      return { found: true, valid: false, error: 'Manifest is missing required fields.' };
    }
    return {
      found: true,
      valid: true,
      projectName: parsed.projectName,
      supportTier: parsed.supportTier,
      capabilities: parsed.capabilities,
    };
  } catch (err) {
    return {
      found: true,
      valid: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function runDoctor(options: {
  cwd?: string;
  runner?: CommandRunner;
} = {}): Promise<DoctorReport> {
  const cwd = options.cwd ?? process.cwd();
  const runner = options.runner ?? defaultCommandRunner;

  const dotnetRes = await checkCommand('dotnet', ['--version'], runner);
  const nodeRes = await checkCommand('node', ['-v'], runner);
  let pythonRes = await checkCommand('python', ['--version'], runner);
  if (!pythonRes.installed) {
    pythonRes = await checkCommand('python3', ['--version'], runner);
  }
  const gitRes = await checkCommand('git', ['--version'], runner);
  const dockerRes = await checkCommand('docker', ['--version'], runner);

  const tools: DoctorToolCheck[] = [
    {
      tool: 'dotnet',
      installed: dotnetRes.installed,
      version: dotnetRes.version,
      minVersion: '10.0.0',
      meetsMinimum: dotnetRes.installed && meetsSemver(dotnetRes.version, [10, 0, 0]),
    },
    {
      tool: 'node',
      installed: nodeRes.installed,
      version: nodeRes.version,
      minVersion: '22.13.0',
      meetsMinimum: nodeRes.installed && meetsSemver(nodeRes.version, [22, 13, 0]),
    },
    {
      tool: 'python',
      installed: pythonRes.installed,
      version: pythonRes.version,
      minVersion: '3.13.0',
      meetsMinimum: pythonRes.installed && meetsSemver(pythonRes.version, [3, 13, 0]),
      optional: true,
    },
    {
      tool: 'git',
      installed: gitRes.installed,
      version: gitRes.version,
      meetsMinimum: gitRes.installed,
    },
    {
      tool: 'docker',
      installed: dockerRes.installed,
      version: dockerRes.version,
      meetsMinimum: dockerRes.installed,
      optional: true,
    },
  ];

  return {
    tools,
    projectManifest: inspectProjectManifest(cwd),
  };
}

export function formatDoctorText(report: DoctorReport): string {
  const lines: string[] = ['Environment Check (read-only):'];
  for (const item of report.tools) {
    const status = !item.installed
      ? item.optional
        ? 'missing (optional)'
        : 'MISSING'
      : item.meetsMinimum
        ? 'OK'
        : `OUTDATED (need >= ${item.minVersion})`;
    const ver = item.version ? ` ${item.version}` : '';
    lines.push(`  - ${item.tool}:${ver} [${status}]`);
  }

  lines.push('', 'Workspace Manifest:');
  if (!report.projectManifest.found) {
    lines.push('  (no .template-p/manifest.json in current directory)');
  } else if (!report.projectManifest.valid) {
    lines.push(`  ! invalid manifest: ${report.projectManifest.error}`);
  } else {
    lines.push(
      `  - project: ${report.projectManifest.projectName}`,
      `  - supportTier: ${report.projectManifest.supportTier}`,
      `  - capabilities: ${report.projectManifest.capabilities?.join(', ') ?? ''}`,
    );
  }
  return lines.join('\n');
}
