import { execa } from 'execa';
import { BackendType } from '../types.js';
import { createInstallerCommand, InstallerCommand } from './installer-command.js';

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

export async function checkCommand(cmd: string, args: string[] = ['--version']): Promise<{ installed: boolean; version?: string }> {
  try {
    const { stdout } = await execa(cmd, args, { timeout: 4000 });
    const version = stdout.trim().split('\n')[0];
    return { installed: true, version };
  } catch {
    return { installed: false };
  }
}

export async function inspectEnvironment(backend: BackendType): Promise<ToolCheckResult[]> {
  const results: ToolCheckResult[] = [];

  // Node is always required for the CLI and frontend
  const nodeCheck = await checkCommand('node', ['-v']);
  if (!nodeCheck.installed) {
    results.push({
      tool: 'node',
      installed: false,
      requiredFor: 'CLI orchestrator and Frontend builds',
      downloadUrl: 'https://nodejs.org/en/download/',
      installerCommand: {
        win32: createInstallerCommand([{ file: 'winget', args: ['install', 'OpenJS.NodeJS.LTS', '--accept-package-agreements', '--accept-source-agreements'] }]),
        darwin: createInstallerCommand([{ file: 'brew', args: ['install', 'node'] }]),
        linux: createInstallerCommand([
          { file: 'sudo', args: ['apt', 'update'] },
          { file: 'sudo', args: ['apt', 'install', '-y', 'nodejs', 'npm'] },
        ]),
      },
    });
  }

  if (backend === 'dotnet') {
    const dotnetCheck = await checkCommand('dotnet', ['--version']);
    results.push({
      tool: 'dotnet',
      installed: dotnetCheck.installed,
      version: dotnetCheck.version,
      requiredFor: '.NET 8 C# Backend compilation & running',
      downloadUrl: 'https://dotnet.microsoft.com/en-us/download/dotnet/8.0',
      installerCommand: {
        win32: createInstallerCommand([{ file: 'winget', args: ['install', 'Microsoft.DotNet.SDK.8', '--accept-package-agreements', '--accept-source-agreements'] }]),
        darwin: createInstallerCommand([{ file: 'brew', args: ['install', 'dotnet-sdk'] }]),
        linux: createInstallerCommand([
          { file: 'sudo', args: ['apt', 'update'] },
          { file: 'sudo', args: ['apt', 'install', '-y', 'dotnet-sdk-8.0'] },
        ]),
      },
    });
  } else if (backend === 'fastapi') {
    let pythonCheck = await checkCommand('python', ['--version']);
    if (!pythonCheck.installed) {
      pythonCheck = await checkCommand('python3', ['--version']);
    }
    results.push({
      tool: 'python',
      installed: pythonCheck.installed,
      version: pythonCheck.version,
      requiredFor: 'FastAPI Python Backend execution & dependencies',
      downloadUrl: 'https://www.python.org/downloads/',
      installerCommand: {
        win32: createInstallerCommand([{ file: 'winget', args: ['install', 'Python.Python.3.11', '--accept-package-agreements', '--accept-source-agreements'] }]),
        darwin: createInstallerCommand([{ file: 'brew', args: ['install', 'python@3.11'] }]),
        linux: createInstallerCommand([
          { file: 'sudo', args: ['apt', 'update'] },
          { file: 'sudo', args: ['apt', 'install', '-y', 'python3', 'python3-pip', 'python3-venv'] },
        ]),
      },
    });
  }

  return results;
}
