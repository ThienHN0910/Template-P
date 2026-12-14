import { execa } from 'execa';
import { BackendType } from '../types.js';
import { createInstallerCommand, InstallerCommand } from './installer-command.js';

export type CommandRunner = (
  file: string,
  args: string[],
  options?: { timeout?: number; stdio?: 'inherit' | 'pipe'; cwd?: string },
) => Promise<{ stdout: string }>;

export const defaultCommandRunner: CommandRunner = async (file, args, options = {}) => {
  const result = await execa(file, args, {
    timeout: options.timeout ?? 4000,
    stdio: options.stdio ?? 'pipe',
    ...(options.cwd ? { cwd: options.cwd } : {}),
  });
  return { stdout: typeof result.stdout === 'string' ? result.stdout : '' };
};

export interface InspectEnvironmentOptions {
  targetVersion?: '8' | '10';
  runner?: CommandRunner;
}

export interface ToolCheckResult {
  tool: string;
  installed: boolean;
  version?: string;
  requiredFor: string;
  downloadUrl: string;
  installerCommand: {
    win32: InstallerCommand;
    darwin: InstallerCommand;
    linux: InstallerCommand;
  };
}

export async function checkCommand(
  cmd: string,
  args: string[] = ['--version'],
  runner: CommandRunner = defaultCommandRunner,
): Promise<{ installed: boolean; version?: string }> {
  try {
    const { stdout } = await runner(cmd, args, { timeout: 4000 });
    const version = stdout.trim().split('\n')[0];
    return { installed: true, version };
  } catch {
    return { installed: false };
  }
}

export async function inspectEnvironment(
  backend: BackendType,
  options: InspectEnvironmentOptions = {},
): Promise<ToolCheckResult[]> {
  const runner = options.runner ?? defaultCommandRunner;
  const dotnetMajor = options.targetVersion ?? '10';
  const results: ToolCheckResult[] = [];

  // Node is always required for the CLI and frontend
  const nodeCheck = await checkCommand('node', ['-v'], runner);
  if (!nodeCheck.installed) {
    results.push({
      tool: 'node',
      installed: false,
      requiredFor: 'CLI orchestrator and Frontend builds (Node.js 22.13+)',
      downloadUrl: 'https://nodejs.org/en/download/',
      installerCommand: {
        win32: createInstallerCommand([
          {
            file: 'winget',
            args: ['install', 'OpenJS.NodeJS.LTS', '--accept-package-agreements', '--accept-source-agreements'],
          },
        ]),
        darwin: createInstallerCommand([{ file: 'brew', args: ['install', 'node'] }]),
        linux: createInstallerCommand([
          { file: 'sudo', args: ['apt', 'update'] },
          { file: 'sudo', args: ['apt', 'install', '-y', 'nodejs', 'npm'] },
        ]),
      },
    });
  }

  if (backend === 'dotnet') {
    const dotnetCheck = await checkCommand('dotnet', ['--version'], runner);
    const wingetPkg = dotnetMajor === '8' ? 'Microsoft.DotNet.SDK.8' : 'Microsoft.DotNet.SDK.10';
    const aptPkg = dotnetMajor === '8' ? 'dotnet-sdk-8.0' : 'dotnet-sdk-10.0';
    const downloadSlug = dotnetMajor === '8' ? '8.0' : '10.0';
    results.push({
      tool: 'dotnet',
      installed: dotnetCheck.installed,
      version: dotnetCheck.version,
      requiredFor: `.NET ${dotnetMajor} C# Backend compilation & running`,
      downloadUrl: `https://dotnet.microsoft.com/en-us/download/dotnet/${downloadSlug}`,
      installerCommand: {
        win32: createInstallerCommand([
          {
            file: 'winget',
            args: ['install', wingetPkg, '--accept-package-agreements', '--accept-source-agreements'],
          },
        ]),
        darwin: createInstallerCommand([{ file: 'brew', args: ['install', 'dotnet-sdk'] }]),
        linux: createInstallerCommand([
          { file: 'sudo', args: ['apt', 'update'] },
          { file: 'sudo', args: ['apt', 'install', '-y', aptPkg] },
        ]),
      },
    });
  } else if (backend === 'fastapi') {
    let pythonCheck = await checkCommand('python', ['--version'], runner);
    if (!pythonCheck.installed) {
      pythonCheck = await checkCommand('python3', ['--version'], runner);
    }
    results.push({
      tool: 'python',
      installed: pythonCheck.installed,
      version: pythonCheck.version,
      requiredFor: 'FastAPI Python 3.13+ Backend execution & dependencies',
      downloadUrl: 'https://www.python.org/downloads/',
      installerCommand: {
        win32: createInstallerCommand([
          {
            file: 'winget',
            args: ['install', 'Python.Python.3.13', '--accept-package-agreements', '--accept-source-agreements'],
          },
        ]),
        darwin: createInstallerCommand([{ file: 'brew', args: ['install', 'python@3.13'] }]),
        linux: createInstallerCommand([
          { file: 'sudo', args: ['apt', 'update'] },
          { file: 'sudo', args: ['apt', 'install', '-y', 'python3', 'python3-pip', 'python3-venv'] },
        ]),
      },
    });
  }

  return results;
}
