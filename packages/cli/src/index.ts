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
import { inspectEnvironment, handleMissingTools } from './installer/index.js';
import { scaffoldProject } from './scaffolder/index.js';
import { assertSupportedProjectSelection } from './configuration-validation.js';
import {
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

export async function run() {
  // Handle graceful Ctrl+C
  process.on('SIGINT', () => {
    p.cancel(pc.yellow('Operation cancelled by user.'));
    process.exit(130);
  });

  const program = new Command();
  program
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
    .option(
      '--ai-context [dir]',
      'Drop the curated AI-context bundle (AGENTS.md, CLAUDE.md, Cursor/Copilot rules, skills, pinned MCP) into an existing project directory (default: current directory) without scaffolding an app',
    )
    .option('--force', 'With --ai-context: overwrite existing AI-context files', false)
    .option('--no-ai', 'Skip AI skill and MCP setup')
    .option('-y, --yes', 'Use defaults and skip interactive questionnaire', false)
    .parse(process.argv);

  const options = program.opts();
  const rawArgName = program.args[0];
  // Alias flags must agree; conflicting values are an error, never a
  // silent pick (applies to dry-run, preset, and default flows alike).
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
      console.error(
        pc.red(
          'Cannot combine --ai-context with a project name, --preset, or selection options. ' +
            'It installs AI context into an existing directory: --ai-context [dir] [--force] [--dry-run].',
        ),
      );
      process.exit(1);
    }
    const { installAiContext } = await import('./ai-context.js');
    const targetDir = typeof options.aiContext === 'string' ? options.aiContext : process.cwd();
    const result = installAiContext(targetDir, {
      force: options.force,
      dryRun: options.dryRun,
    });
    const verb = result.dryRun ? 'Would write' : 'Wrote';
    p.log.info(
      `${result.dryRun ? '[dry-run] ' : ''}AI context for "${result.stack.projectName}" ` +
        `(${result.stack.golden ? 'golden .NET Clean base' : 'existing project'}, frontend: ${result.stack.frontend}, database: ${result.stack.database})`,
    );
    for (const file of result.written) {
      console.log(`  + ${file}`);
    }
    if (result.written.length === 0) {
      console.log('  (nothing to write)');
    }
    if (result.skipped.length > 0) {
      p.log.warn(
        pc.yellow(
          `Skipped ${result.skipped.length} existing file(s) (not overwritten; re-run with --force to replace):`,
        ),
      );
      for (const file of result.skipped) {
        console.log(`  = ${file}`);
      }
    }
    p.outro(pc.green(`${verb} ${result.written.length} AI-context file(s) in ${targetDir}`));
    return;
  }

  if (options.force) {
    console.error(pc.red('--force is only supported together with --ai-context.'));
    process.exit(1);
  }

  if (options.dryRun) {
    const { executeDryRun, formatPlanText } = await import('./engine/index.js');
    const plan = executeDryRun({
      preset: options.preset,
      name: rawArgName,
      backend: options.backend,
      arch: options.arch,
      frontend: options.frontend,
      database: databaseOption,
      packageManager: packageManagerOption,
    });
    console.log(formatPlanText(plan));
    return;
  }

  if (options.preset) {
    if (hasSelectionFlags) {
      console.error(
        pc.red(
          'Cannot combine --preset with selection options (--backend, --arch, --frontend, --database). ' +
            'Choose a preset or explicit selections, not both.',
        ),
      );
      process.exit(1);
    }
    const { scaffoldStack, BUILTIN_PRESETS } = await import('./engine/index.js');
    const preset = BUILTIN_PRESETS[options.preset];
    if (!preset) {
      console.error(pc.red(`Preset "${options.preset}" not found.`));
      process.exit(1);
    }
    const projectName = rawArgName || 'my-p-app';
    const nameValidationError = validateProjectName(projectName);
    if (nameValidationError) {
      throw new Error(nameValidationError);
    }
    const targetDir = resolveProjectTarget(process.cwd(), projectName);
    assertTargetDirectoryIsAvailable(targetDir);
    const packageManager = packageManagerOption;
    if (packageManager && !['pnpm', 'npm', 'bun'].includes(packageManager)) {
      throw new Error(`Unsupported package manager: ${packageManager}`);
    }
    if (options.offline) {
      p.log.info(pc.dim('Presets are generated from bundled blueprints; no downloads are needed.'));
    }
    if (options.ai === false && !GOLDEN_PRESETS.includes(options.preset)) {
      p.log.info(pc.dim('Experimental presets do not include the AI-context bundle; --no-ai has no effect here.'));
    }
    if (EXPERIMENTAL_PRESETS.includes(options.preset)) {
      p.log.warn(
        pc.yellow(
          `Preset "${options.preset}" is experimental/frozen: it is not verified end to end in CI ` +
            'and may be removed in the next major version.',
        ),
      );
    }
    await scaffoldStack(
      {
        ...preset,
        project: {
          ...preset.project,
          name: projectName,
          packageManager: packageManager || preset.project.packageManager,
        },
      },
      targetDir,
      { aiContext: options.ai !== false },
    );
    p.outro(pc.green(`Successfully scaffolded v3 preset "${options.preset}" at ${targetDir}`));
    return;
  }

  if (process.stdout.isTTY) {
    console.clear();
  }
  p.log.warn(
    pc.yellow(
      'The interactive/selection (v2) flow is deprecated and will be removed in the next major version. ' +
        `Prefer a golden preset: --preset ${GOLDEN_PRESETS.join(' | --preset ')}.`,
    ),
  );
  p.intro(pc.bgCyan(pc.black(' CREATE-TEMPLATE ')) + pc.bold(' Universal Fullstack & AI Agent Scaffolder'));

  let projectName = rawArgName || 'my-p-app';
  let packageManager: PackageManager = (packageManagerOption as PackageManager) || 'pnpm';
  const backendType = (options.backend as BackendType) || 'dotnet';
  const defaultArchByBackend: Record<BackendType, string> = {
    dotnet: 'webapi-ddd',
    node: 'fastify-clean',
    fastapi: 'modular',
  };
  let backend = {
    type: backendType,
    architecture: options.arch || defaultArchByBackend[backendType],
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

  // Explicit selection flags mean scripted use: honor them with defaults
  // for the rest instead of opening prompts that would ignore the flags.
  const isInteractive = !options.yes && !hasSelectionFlags && process.stdin.isTTY;

  if (isInteractive) {
    // 1. Project Name
    projectName = await promptProjectName(rawArgName || 'my-p-app');

    // 2. Package Manager
    packageManager = await promptPackageManager();

    // 3. Backend & Architecture
    backend = await promptBackend();

    // 4. Database Selection
    database = await promptDatabase();

    // 5. Pre-flight Check for Backend Runtime
    const s = p.spinner();
    s.start(`Checking system runtime environment for ${pc.bold(backend.type)}...`);
    const checkResults = await inspectEnvironment(backend.type);
    const missing = checkResults.filter((r) => !r.installed);

    if (missing.length === 0) {
      s.stop(pc.green('All required runtimes are available.'));
    } else {
      s.stop(pc.yellow('One or more required runtimes are missing.'));
      await handleMissingTools(missing);
    }

    // 6. Frontend & Features
    frontend = await promptFrontend();

    // 7. Editor & IDE Selection
    ide = await promptIde();

    // 8. AI Coding Agents & Skills Bundle
    ai = await promptAiSkills();
  } else {
    p.log.info(pc.dim('Non-interactive mode: Using configured flags or sensible defaults.'));
  }

  if (options.ai === false) {
    ai = { enabled: false, agents: [], packages: [], mcp: false };
  }

  const nameValidationError = validateProjectName(projectName);
  if (nameValidationError) {
    throw new Error(nameValidationError);
  }

  assertSupportedProjectSelection({
    backend: backend.type,
    architecture: backend.architecture,
    frontend: frontend.type,
    database,
    packageManager,
  });

  const targetDir = resolveProjectTarget(process.cwd(), projectName);
  assertTargetDirectoryIsAvailable(targetDir);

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

  // 8. Execute Scaffolding
  const scaffoldSpinner = p.spinner();
  scaffoldSpinner.start(`Scaffolding fullstack monorepo into ${pc.bold(pc.cyan(projectName))}...`);

  try {
    await scaffoldProject(config);
    scaffoldSpinner.stop(pc.green('Project assembled successfully.'));
  } catch (err: unknown) {
    scaffoldSpinner.stop(pc.red('Scaffolding failed.'));
    p.log.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }

  // 9. Summary & Next steps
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

  p.note(
    `Next steps to get started:\n\n` +
      `  1. ${pc.cyan(`cd ${config.projectName}`)}\n` +
      `  2. ${pc.cyan(`${config.packageManager} install`)}${dbInstruction}\n` +
      `  3. ${pc.cyan(`${config.packageManager} dev`)}         (Runs Backend & Frontend simultaneously!)\n\n` +
      aiSummary,
    pc.bold(pc.green('Project ready'))
  );

  p.outro(pc.bold(pc.cyan(`Happy coding with ${config.projectName}!`)));
}

run().catch((err) => {
  console.error(pc.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
  if (process.env.CREATE_TEMPLATE_DEBUG) {
    console.error(err);
  }
  process.exit(1);
});
