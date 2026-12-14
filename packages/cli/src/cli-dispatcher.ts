import * as p from '@clack/prompts';
import pc from 'picocolors';
import { Command, Option } from 'commander';
import {
  promptProjectName,
  promptPackageManager,
  promptBackend,
  promptDatabase,
  promptFrontend,
  promptIde,
  promptAiSkills,
} from './prompts/index.js';
import { inspectEnvironment, handleMissingTools, ToolCheckResult, type CommandRunner } from './installer/index.js';
import { scaffoldProject } from './scaffolder/index.js';
import { assertSupportedProjectSelection } from './configuration-validation.js';
import type {
  AiSkillsChoice,
  ProjectConfig,
  BackendType,
  FrontendType,
  FrontendFeatures,
  DatabaseChoice,
  PackageManager,
  IdeChoice,
} from './types.js';
import { assertTargetDirectoryIsAvailable, resolveProjectTarget, validateProjectName } from './project-target.js';
import { CLI_VERSION } from './version.js';
import { resolveAliasedOption } from './cli-options.js';
import { BUILTIN_PRESETS, EXPERIMENTAL_PRESETS, GOLDEN_PRESETS } from './engine/configuration/presets.js';
import {
  addCapability,
  executeDryRun,
  explainCapability,
  formatAddText,
  formatDoctorText,
  formatExplainText,
  formatListText,
  formatPlanText,
  listCatalog,
  normalizeQualityGate,
  runDoctor,
  scaffoldStack,
  type AddCapabilityResult,
  type DoctorReport,
} from './engine/index.js';
import type { CiProvider, ExecutionPlan, StackConfiguration, ScaffoldStackOptions } from './engine/index.js';
import { installAiContext, type InstallAiContextOptions, type InstallAiContextResult } from './ai-context.js';

export class CliError extends Error {
  readonly exitCode: number;

  constructor(message: string, exitCode = 1) {
    super(message);
    this.name = 'CliError';
    this.exitCode = exitCode;
  }
}

export interface CliOutput {
  intro: (message: string) => void;
  outro: (message: string) => void;
  info: (message: string) => void;
  warn: (message: string) => void;
  error: (message: string) => void;
  note: (message: string, title?: string) => void;
  line: (message: string) => void;
  clear: () => void;
}

export interface CliAdapters {
  cwd?: string;
  isTTY?: boolean;
  output?: CliOutput;
  assertTargetAvailable?: (targetDir: string) => void;
  resolveTarget?: (cwd: string, name: string) => string;
  scaffoldPreset?: (config: StackConfiguration, targetDir: string, options?: ScaffoldStackOptions) => Promise<void>;
  scaffoldLegacy?: (config: ProjectConfig) => Promise<void>;
  executeDryRun?: typeof executeDryRun;
  installAiContext?: (targetDir: string, options?: InstallAiContextOptions) => InstallAiContextResult;
  inspectEnvironment?: (backend: BackendType) => Promise<ToolCheckResult[]>;
  handleMissingTools?: (missing: ToolCheckResult[]) => Promise<void>;
  commandRunner?: CommandRunner;
  prompts?: {
    projectName: typeof promptProjectName;
    packageManager: typeof promptPackageManager;
    backend: typeof promptBackend;
    database: typeof promptDatabase;
    frontend: typeof promptFrontend;
    ide: typeof promptIde;
    aiSkills: typeof promptAiSkills;
  };
}

export interface CliDispatchResult {
  action: 'ai-context' | 'dry-run' | 'preset' | 'legacy' | 'list' | 'explain' | 'doctor' | 'add' | 'info';
  plan?: ExecutionPlan;
  aiResult?: InstallAiContextResult;
  doctorReport?: DoctorReport;
  addResult?: AddCapabilityResult;
  targetDir?: string;
}

const defaultOutput: CliOutput = {
  intro: (msg) => p.intro(msg),
  outro: (msg) => p.outro(msg),
  info: (msg) => p.log.info(msg),
  warn: (msg) => p.log.warn(msg),
  error: (msg) => console.error(msg),
  note: (msg, title) => p.note(msg, title),
  line: (msg) => console.log(msg),
  clear: () => {
    if (process.stdout.isTTY) console.clear();
  },
};

export const DEFAULT_ARCH_BY_BACKEND: Record<BackendType, string> = {
  dotnet: 'webapi-ddd',
  node: 'fastify-clean',
  fastapi: 'modular',
};

type MatchedSubcommand =
  | { kind: 'list' }
  | { kind: 'explain'; capability: string }
  | { kind: 'doctor'; dir?: string }
  | { kind: 'add'; capability: string; dir?: string; dryRun: boolean; force: boolean };

export function createCliProgram(onSubcommand?: (cmd: MatchedSubcommand) => void): Command {
  const program = new Command()
    .name('create-template')
    .description('Scaffold a full-stack monorepo base: golden .NET Clean presets, plus experimental stacks')
    .version(CLI_VERSION, '-v, --version', 'Print the CLI version')
    .argument('[project-name]', 'Name of the project directory')
    .addOption(new Option('-b, --backend <type>', 'Backend framework').choices(['dotnet', 'node', 'fastapi']))
    .addOption(
      new Option('-a, --arch <architecture>', 'Backend architecture').choices([
        'webapi-ddd',
        'webapi-mvc',
        'express-ddd',
        'fastify-clean',
        'modular',
        'blank',
      ]),
    )
    .addOption(new Option('-f, --frontend <type>', 'Frontend framework').choices(['vue3', 'react', 'nextjs', 'nuxt3']))
    .addOption(new Option('-d, --database <type>', 'Database').choices(['postgres', 'mysql', 'sqlite', 'none']))
    .addOption(new Option('--db <type>', 'Database alias').choices(['postgres', 'mysql', 'sqlite', 'none']))
    .addOption(new Option('-p, --package-manager <pm>', 'Package manager').choices(['pnpm', 'npm', 'bun']))
    .addOption(new Option('--pm <pm>', 'Package manager shorthand').choices(['pnpm', 'npm', 'bun']))
    .option('--dry-run', 'Generate execution plan without writing files to disk', false)
    .addOption(
      new Option(
        '--preset <presetName>',
        `Use a built-in stack preset (golden: ${GOLDEN_PRESETS.join(', ')}; experimental: ${EXPERIMENTAL_PRESETS.join(', ')})`,
      ).choices(Object.keys(BUILTIN_PRESETS)),
    )
    .option('--offline', 'Use vendored blueprints and skip remote generator downloads', false)
    .addOption(
      new Option('--ci <provider>', 'CI provider workflow to generate').choices([
        'github',
        'gitlab',
        'both',
        'none',
      ]),
    )
    .option('--max-file-lines <n>', 'Maximum lines per source file for lint and CI quality gates')
    .option('--max-fn-lines <n>', 'Maximum lines per function/method for lint and CI quality gates')
    .option(
      '--ai-context [dir]',
      'Drop the curated AI-context bundle (AGENTS.md, CLAUDE.md, Cursor/Copilot rules, skills, pinned MCP) into an existing project directory (default: current directory) without scaffolding an app',
    )
    .option('--force', 'With --ai-context: overwrite existing AI-context files', false)
    .option('--no-ai', 'Skip AI skill and MCP setup')
    .option('-y, --yes', 'Use defaults and skip interactive questionnaire', false)
    .action(() => {
      // Handled after program.parse(argv) when no subcommand matched.
    });

  program
    .command('list')
    .description('List built-in presets, capabilities, and honest support tiers')
    .action(() => onSubcommand?.({ kind: 'list' }));

  program
    .command('explain <capability>')
    .description('Inspect capability metadata, dependencies, conflicts, and requirements')
    .action((capability: string) => onSubcommand?.({ kind: 'explain', capability }));

  program
    .command('doctor [dir]')
    .description('Inspect required host runtimes (.NET 10, Node 22.13+, Python 3.13, Git, Docker) and project manifest')
    .action((dir?: string) => onSubcommand?.({ kind: 'doctor', dir }));

  program
    .command('add <capability> [dir]')
    .description('Safely add a supported capability (storage/s3, cache/redis, email/smtp, observability/otel, ci/github, ci/gitlab, infra/lb) to an existing Golden project')
    .option('--dry-run', 'Preview changes without writing to disk', false)
    .option('--force', 'Allow updates even if git working tree is dirty or managed files were modified', false)
    .action((capability: string, dir: string | undefined, opts: { dryRun?: boolean; force?: boolean }) => {
      const parentOpts = program.opts<{ dryRun?: boolean; force?: boolean }>();
      onSubcommand?.({
        kind: 'add',
        capability,
        dir,
        dryRun: Boolean(opts.dryRun || parentOpts.dryRun),
        force: Boolean(opts.force || parentOpts.force),
      });
    });

  return program;
}

/**
 * Dispatch a CLI invocation behind injectable adapters so routing, flags,
 * and validation can be tested in-process without spawning or process.exit.
 */
export async function dispatchCli(
  argv: string[],
  adapters: CliAdapters = {},
): Promise<CliDispatchResult> {
  const cwd = adapters.cwd ?? process.cwd();
  const output = adapters.output ?? defaultOutput;
  const assertTargetAvailable = adapters.assertTargetAvailable ?? assertTargetDirectoryIsAvailable;
  const resolveTarget = adapters.resolveTarget ?? resolveProjectTarget;
  const runDryRun = adapters.executeDryRun ?? executeDryRun;
  const runInstallAiContext = adapters.installAiContext ?? installAiContext;
  const runScaffoldPreset = adapters.scaffoldPreset ?? scaffoldStack;
  const runScaffoldLegacy = adapters.scaffoldLegacy ?? scaffoldProject;
  const runInspect = adapters.inspectEnvironment ?? ((backend: BackendType) => inspectEnvironment(backend, { targetVersion: '8' }));
  const runHandleMissing = adapters.handleMissingTools ?? handleMissingTools;
  const prompts = adapters.prompts ?? {
    projectName: promptProjectName,
    packageManager: promptPackageManager,
    backend: promptBackend,
    database: promptDatabase,
    frontend: promptFrontend,
    ide: promptIde,
    aiSkills: promptAiSkills,
  };

  let matchedSubcommand: MatchedSubcommand | undefined;
  const program = createCliProgram((cmd) => {
    matchedSubcommand = cmd;
  });
  let displayedInfoOnly = false;
  program.exitOverride((err) => {
    if (err.exitCode === 0) {
      displayedInfoOnly = true;
      return;
    }
    throw new CliError(err.message, err.exitCode || 1);
  });
  program.parse(argv);

  if (displayedInfoOnly) {
    return { action: 'info' };
  }

  if (matchedSubcommand) {
    if (matchedSubcommand.kind === 'list') {
      output.line(formatListText(listCatalog()));
      return { action: 'list' };
    }
    if (matchedSubcommand.kind === 'explain') {
      try {
        const cap = explainCapability(matchedSubcommand.capability);
        output.line(formatExplainText(cap));
        return { action: 'explain' };
      } catch (err) {
        throw new CliError(err instanceof Error ? err.message : String(err));
      }
    }
    if (matchedSubcommand.kind === 'doctor') {
      const targetDir = matchedSubcommand.dir ? resolveTarget(cwd, matchedSubcommand.dir) : cwd;
      const report = await runDoctor({ cwd: targetDir, runner: adapters.commandRunner });
      output.line(formatDoctorText(report));
      return { action: 'doctor', doctorReport: report, targetDir };
    }
    const targetDir = matchedSubcommand.dir ? resolveTarget(cwd, matchedSubcommand.dir) : cwd;
    try {
      const addResult = await addCapability({
        capability: matchedSubcommand.capability,
        targetDir,
        dryRun: matchedSubcommand.dryRun,
        force: matchedSubcommand.force,
        commandRunner: adapters.commandRunner,
      });
      output.line(formatAddText(addResult));
      return { action: 'add', addResult, targetDir };
    } catch (err) {
      throw new CliError(err instanceof Error ? err.message : String(err));
    }
  }

  const options = program.opts();
  const rawArgName = program.args[0];
  const databaseOption = resolveAliasedOption(options.database, options.db, '--database', '--db');
  const packageManagerOption = resolveAliasedOption(
    options.packageManager,
    options.pm,
    '--package-manager',
    '--pm',
  );

  const hasSelectionFlags =
    options.backend !== undefined ||
    options.arch !== undefined ||
    options.frontend !== undefined ||
    options.database !== undefined ||
    options.db !== undefined;

  if (options.aiContext !== undefined) {
    if (options.preset || hasSelectionFlags || rawArgName) {
      throw new CliError(
        'Cannot combine --ai-context with a project name, --preset, or selection options. ' +
          'It installs AI context into an existing directory: --ai-context [dir] [--force] [--dry-run].',
      );
    }
    const targetDir = typeof options.aiContext === 'string' ? options.aiContext : cwd;
    const result = runInstallAiContext(targetDir, {
      force: options.force,
      dryRun: options.dryRun,
    });
    const verb = result.dryRun ? 'Would write' : 'Wrote';
    output.info(
      `${result.dryRun ? '[dry-run] ' : ''}AI context for "${result.stack.projectName}" ` +
        `(${result.stack.golden ? 'golden .NET Clean base' : 'existing project'}, frontend: ${result.stack.frontend}, database: ${result.stack.database})`,
    );
    for (const file of result.written) {
      output.line(`  + ${file}`);
    }
    if (result.written.length === 0) {
      output.line('  (nothing to write)');
    }
    if (result.skipped.length > 0) {
      output.warn(
        pc.yellow(
          `Skipped ${result.skipped.length} existing file(s) (not overwritten; re-run with --force to replace):`,
        ),
      );
      for (const file of result.skipped) {
        output.line(`  = ${file}`);
      }
    }
    output.outro(pc.green(`${verb} ${result.written.length} AI-context file(s) in ${targetDir}`));
    return { action: 'ai-context', aiResult: result, targetDir };
  }

  if (options.force) {
    throw new CliError('--force is only supported together with --ai-context.');
  }

  const maxFileLinesOpt =
    options.maxFileLines !== undefined ? Number(options.maxFileLines) : undefined;
  const maxFnLinesOpt = options.maxFnLines !== undefined ? Number(options.maxFnLines) : undefined;
  const ciOpt = options.ci as CiProvider | undefined;

  if (maxFileLinesOpt !== undefined || maxFnLinesOpt !== undefined) {
    try {
      normalizeQualityGate({ maxFileLines: maxFileLinesOpt, maxFnLines: maxFnLinesOpt });
    } catch (err) {
      throw new CliError(err instanceof Error ? err.message : String(err));
    }
  }

  if (options.dryRun) {
    const plan = runDryRun({
      preset: options.preset,
      name: rawArgName,
      backend: options.backend,
      arch: options.arch,
      frontend: options.frontend,
      database: databaseOption,
      packageManager: packageManagerOption,
      ci: ciOpt,
      maxFileLines: maxFileLinesOpt,
      maxFnLines: maxFnLinesOpt,
      aiContext: options.ai !== false,
    });
    output.line(formatPlanText(plan));
    return { action: 'dry-run', plan };
  }

  const hasQualityOrCiFlags =
    ciOpt !== undefined || maxFileLinesOpt !== undefined || maxFnLinesOpt !== undefined;

  if (options.preset) {
    if (hasSelectionFlags) {
      throw new CliError(
        'Cannot combine --preset with selection options (--backend, --arch, --frontend, --database). ' +
          'Choose a preset or explicit selections, not both.',
      );
    }
    const preset = BUILTIN_PRESETS[options.preset];
    if (!preset) {
      throw new CliError(`Preset "${options.preset}" not found.`);
    }
    const isGoldenPreset = (GOLDEN_PRESETS as readonly string[]).includes(options.preset);
    if (hasQualityOrCiFlags && !isGoldenPreset) {
      throw new CliError(
        `--ci, --max-file-lines, and --max-fn-lines are only supported on Golden presets (${GOLDEN_PRESETS.join(', ')}).`,
      );
    }
    const projectName = rawArgName || 'my-p-app';
    const nameValidationError = validateProjectName(projectName);
    if (nameValidationError) {
      throw new CliError(nameValidationError);
    }
    const targetDir = resolveTarget(cwd, projectName);
    assertTargetAvailable(targetDir);
    const packageManager = packageManagerOption;
    if (packageManager && !['pnpm', 'npm', 'bun'].includes(packageManager)) {
      throw new CliError(`Unsupported package manager: ${packageManager}`);
    }
    if (options.offline) {
      output.info(pc.dim('Presets are generated from bundled blueprints; no downloads are needed.'));
    }
    if (options.ai === false && !isGoldenPreset) {
      output.info(pc.dim('Experimental presets do not include the AI-context bundle; --no-ai has no effect here.'));
    }
    if (EXPERIMENTAL_PRESETS.includes(options.preset)) {
      output.warn(
        pc.yellow(
          `Preset "${options.preset}" is experimental/frozen: it is not verified end to end in CI ` +
            'and may be removed in the next major version.',
        ),
      );
    }
    await runScaffoldPreset(
      {
        ...preset,
        project: {
          ...preset.project,
          name: projectName,
          packageManager: (packageManager || preset.project.packageManager) as PackageManager,
        },
        ...(isGoldenPreset && ciOpt ? { ci: { provider: ciOpt } } : {}),
        ...(isGoldenPreset && (maxFileLinesOpt !== undefined || maxFnLinesOpt !== undefined)
          ? {
              qualityGate: normalizeQualityGate({
                maxFileLines: maxFileLinesOpt,
                maxFnLines: maxFnLinesOpt,
              }),
            }
          : {}),
      },
      targetDir,
      { aiContext: options.ai !== false },
    );
    output.outro(pc.green(`Successfully scaffolded v3 preset "${options.preset}" at ${targetDir}`));
    return { action: 'preset', targetDir };
  }

  if (hasQualityOrCiFlags) {
    throw new CliError(
      `--ci, --max-file-lines, and --max-fn-lines require a Golden preset (--preset ${GOLDEN_PRESETS.join(' | ')}) or --dry-run.`,
    );
  }

  output.clear();
  output.warn(
    pc.yellow(
      'The interactive/selection (v2) flow is deprecated and will be removed in the next major version. ' +
        `Prefer a golden preset: --preset ${GOLDEN_PRESETS.join(' | --preset ')}.`,
    ),
  );
  output.intro(pc.bgCyan(pc.black(' CREATE-TEMPLATE ')) + pc.bold(' Universal Fullstack & AI Agent Scaffolder'));

  let projectName = rawArgName || 'my-p-app';
  let packageManager: PackageManager = (packageManagerOption as PackageManager) || 'pnpm';
  const backendType = (options.backend as BackendType) || 'dotnet';
  let backend = {
    type: backendType,
    architecture: options.arch || DEFAULT_ARCH_BY_BACKEND[backendType],
    version: '8.0',
  };
  let database: DatabaseChoice = (databaseOption as DatabaseChoice) || 'postgres';
  let frontend: { type: FrontendType; features: FrontendFeatures } = {
    type: (options.frontend as FrontendType) || 'vue3',
    features: {
      typescript: true,
      router: true,
      stateManagement: 'pinia',
      linter: 'eslint',
      prettier: true,
      vitest: true,
      darkMode: true,
      styling: 'scss',
      i18n: true,
    },
  };
  let ide: IdeChoice[] = ['vscode'];
  let ai: AiSkillsChoice = {
    enabled: options.ai !== false,
    agents: ['gemini', 'claude', 'cursor'],
    packages: ['mattpocock/skills', 'taste', 'ponytail'],
    mcp: true,
  };

  const isInteractive = !options.yes && !hasSelectionFlags && (adapters.isTTY ?? Boolean(process.stdin.isTTY));

  if (isInteractive) {
    projectName = await prompts.projectName(rawArgName || 'my-p-app');
    packageManager = await prompts.packageManager();
    backend = await prompts.backend();
    database = await prompts.database();

    const s = p.spinner();
    s.start(`Checking system runtime environment for ${pc.bold(backend.type)}...`);
    const checkResults = await runInspect(backend.type);
    const missing = checkResults.filter((r) => !r.installed);

    if (missing.length === 0) {
      s.stop(pc.green('All required runtimes are available.'));
    } else {
      s.stop(pc.yellow('One or more required runtimes are missing.'));
      await runHandleMissing(missing);
    }

    frontend = await prompts.frontend();
    ide = await prompts.ide();
    ai = await prompts.aiSkills();
  } else {
    output.info(pc.dim('Non-interactive mode: Using configured flags or sensible defaults.'));
  }

  if (options.ai === false) {
    ai = { enabled: false, agents: [], packages: [], mcp: false };
  }

  const nameValidationError = validateProjectName(projectName);
  if (nameValidationError) {
    throw new CliError(nameValidationError);
  }

  assertSupportedProjectSelection({
    backend: backend.type,
    architecture: backend.architecture,
    frontend: frontend.type,
    database,
    packageManager,
  });

  const targetDir = resolveTarget(cwd, projectName);
  assertTargetAvailable(targetDir);

  const config: ProjectConfig = {
    projectName,
    packageManager,
    backend,
    database,
    frontend,
    ide,
    ai,
    offline: options.offline,
    targetDir,
  };

  const scaffoldSpinner = adapters.isTTY === false ? null : p.spinner();
  scaffoldSpinner?.start(`Scaffolding fullstack monorepo into ${pc.bold(pc.cyan(projectName))}...`);

  try {
    await runScaffoldLegacy(config);
    scaffoldSpinner?.stop(pc.green('Project assembled successfully.'));
  } catch (err: unknown) {
    scaffoldSpinner?.stop(pc.red('Scaffolding failed.'));
    throw new CliError(err instanceof Error ? err.message : String(err));
  }

  const dbInstruction =
    config.database === 'postgres' || config.database === 'mysql'
      ? `\n  2. ${pc.yellow('docker compose up -d')}     (Start local database)`
      : '';
  const aiSummary =
    config.ai.enabled === false
      ? 'AI skill and MCP setup skipped (--no-ai).'
      : `AI Agent super-powers loaded:\n` +
        `  - Agent instructions in ${pc.bold('AGENTS.md')}, ${pc.bold('CLAUDE.md')}, ${pc.bold('.cursorrules')}\n` +
        `  - Agent skills in ${pc.bold('.gemini/skills/')}\n` +
        `  - MCP servers in ${pc.bold('mcp.json')}`;

  output.note(
    `Next steps to get started:\n\n` +
      `  1. ${pc.cyan(`cd ${config.projectName}`)}\n` +
      `  2. ${pc.cyan(`${config.packageManager} install`)}${dbInstruction}\n` +
      `  3. ${pc.cyan(`${config.packageManager} dev`)}         (Runs Backend & Frontend simultaneously!)\n\n` +
      aiSummary,
    pc.bold(pc.green('Project ready')),
  );

  output.outro(pc.bold(pc.cyan(`Happy coding with ${config.projectName}!`)));
  return { action: 'legacy', targetDir };
}
