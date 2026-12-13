/**
 * Structured, allowlisted system-package-manager commands for auto-installing
 * missing runtimes. Commands are executed as an executable plus an argument
 * array, never through a shell, so no shell metacharacter in an argument can
 * chain extra commands. Only the installers the CLI itself offers are allowed.
 */
export interface InstallerStep {
  file: string;
  args: string[];
}

export interface InstallerCommand {
  steps: InstallerStep[];
}

export const ALLOWED_INSTALLER_FILES = ['winget', 'brew', 'sudo'] as const;

// Package ids, flags, and versions only: no shell metacharacters, whitespace,
// quotes, or redirection.
const SAFE_ARG = /^[A-Za-z0-9@._+\/:=,-]+$/;

export function assertAllowedInstallerCommand(command: InstallerCommand): void {
  if (!command.steps || command.steps.length === 0) {
    throw new Error('Installer command must contain at least one step.');
  }

  for (const step of command.steps) {
    if (!(ALLOWED_INSTALLER_FILES as readonly string[]).includes(step.file)) {
      throw new Error(`Installer executable is not allowlisted: ${step.file}`);
    }
    for (const arg of step.args) {
      if (!SAFE_ARG.test(arg)) {
        throw new Error(`Installer argument is not allowed: ${arg}`);
      }
    }

    if (step.file === 'winget' && step.args[0] !== 'install') {
      throw new Error('Only "winget install" is allowed.');
    }
    if (step.file === 'brew' && step.args[0] !== 'install') {
      throw new Error('Only "brew install" is allowed.');
    }
    if (
      step.file === 'sudo' &&
      (step.args[0] !== 'apt' || (step.args[1] !== 'update' && step.args[1] !== 'install'))
    ) {
      throw new Error('Only "sudo apt update" and "sudo apt install" are allowed.');
    }
  }
}

export function createInstallerCommand(steps: InstallerStep[]): InstallerCommand {
  const command: InstallerCommand = { steps };
  assertAllowedInstallerCommand(command);
  return command;
}

export function formatInstallerCommand(command: InstallerCommand): string {
  return command.steps.map((step) => [step.file, ...step.args].join(' ')).join(' && ');
}
