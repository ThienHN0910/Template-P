import { BUILTIN_PRESETS } from './configuration/presets.js';
import { normalizeConfiguration, normalizeQualityGate } from './configuration/normalizer.js';
import type { CiProvider, StackConfiguration } from './configuration/schema.js';
import { resolveCapabilities } from './resolver/resolver.js';
import { buildExecutionPlan } from './planner/planner.js';
import type { ExecutionPlan } from './planner/types.js';
import { assertSupportedProjectSelection } from '../configuration-validation.js';
import { collectScaffoldOperations } from './scaffolder.js';
import { validateProjectName } from '../project-target.js';

export * from './configuration/schema.js';
export * from './configuration/normalizer.js';
export * from './configuration/presets.js';
export * from './registry/types.js';
export * from './registry/registry.js';
export * from './resolver/resolver.js';
export * from './planner/types.js';
export * from './planner/planner.js';
export * from './planner/formatter.js';
export * from './manifest/manifest.js';
export * from './scaffolder.js';
export * from './lifecycle/index.js';

export interface DryRunOptions {
  preset?: string;
  name?: string;
  /** v2 selection-surface options, as accepted by the default CLI flow. */
  backend?: string;
  arch?: string;
  architecture?: string;
  frontend?: string;
  database?: string;
  db?: string;
  packageManager?: string;
  pm?: string;
  ci?: CiProvider;
  maxFileLines?: number;
  maxFnLines?: number;
  aiContext?: boolean;
}

const packageManagers = new Set(['pnpm', 'npm', 'bun']);

function assertValidDryRunName(name: string | undefined): void {
  if (name === undefined) return;
  const error = validateProjectName(name);
  if (error) {
    throw new Error(`Invalid project name "${name}": ${error}`);
  }
}

function resolvePackageManager(options: DryRunOptions): string | undefined {
  const packageManager = options.packageManager ?? options.pm;
  if (packageManager !== undefined && !packageManagers.has(packageManager)) {
    throw new Error(
      `Unsupported package manager: ${packageManager}. Supported package managers are pnpm, npm, and bun.`,
    );
  }
  return packageManager;
}

/**
 * Map a v2 selection (the default interactive/non-interactive surface) onto a
 * v3 StackConfiguration. Combinations with no faithful v3 equivalent throw a
 * clear error instead of silently planning a different stack.
 */
function configurationFromSelection(options: DryRunOptions): StackConfiguration {
  const arch = options.arch ?? options.architecture;
  const backend =
    options.backend ??
    (arch === 'fastify-clean' || arch === 'express-ddd'
      ? 'node'
      : arch === 'modular'
        ? 'fastapi'
        : 'dotnet');
  const architecture =
    arch ??
    (backend === 'node' ? 'fastify-clean' : backend === 'fastapi' ? 'modular' : 'webapi-ddd');
  const frontend = options.frontend ?? 'vue3';
  const database = options.database ?? options.db ?? 'postgres';
  const packageManager = resolvePackageManager(options) ?? 'pnpm';

  // Rejects unknown backends/frontends/databases (including v3-only values
  // such as sqlserver, mongodb, and frontend "none", which are only
  // available through presets) and arch/backend mismatches.
  assertSupportedProjectSelection({ backend, architecture, frontend, database, packageManager });

  if (architecture === 'webapi-mvc') {
    throw new Error(
      'Unsupported dry-run architecture "webapi-mvc": the v3 capability engine has no MVC architecture. ' +
        'Use --arch webapi-ddd for a dry-run plan, or scaffold webapi-mvc with the default (non-dry-run) flow.',
    );
  }
  if (backend === 'node' && architecture === 'blank') {
    throw new Error(
      'Unsupported dry-run combination: backend "node" with architecture "blank" has no faithful v3 capability mapping. ' +
        'Use --arch express-ddd or --arch fastify-clean for a dry-run plan.',
    );
  }
  if (architecture === 'blank' && database !== 'none') {
    throw new Error(
      `Unsupported dry-run combination: architecture "blank" requires database "none", not "${database}".`,
    );
  }

  const runtime =
    backend === 'dotnet' ? 'dotnet' : backend === 'fastapi' ? 'python' : 'node';
  const framework =
    backend === 'dotnet'
      ? 'aspnet-core'
      : backend === 'fastapi'
        ? 'fastapi'
        : architecture === 'fastify-clean'
          ? 'fastify'
          : 'express';
  const stackArchitecture =
    architecture === 'blank' ? 'blank' : architecture === 'modular' ? 'modular' : 'clean';
  const frontendFramework =
    frontend === 'vue3'
      ? 'vue'
      : frontend === 'nextjs'
        ? 'next'
        : frontend === 'nuxt3'
          ? 'nuxt'
          : 'react';
  const stackDatabase = database === 'postgres' ? 'postgresql' : database;

  return normalizeConfiguration({
    schemaVersion: 1,
    project: {
      name: options.name || 'my-p-app',
      packageManager,
    },
    backend: { runtime, framework, architecture: stackArchitecture },
    persistence: { database: stackDatabase },
    frontend: {
      framework: frontendFramework,
      rendering:
        frontendFramework === 'next' || frontendFramework === 'nuxt' ? 'hybrid' : 'spa',
      styling: 'tailwind',
      features: ['theme'],
    },
    capabilities: {},
  });
}

export function executeDryRun(options: DryRunOptions): ExecutionPlan {
  assertValidDryRunName(options.name);
  const packageManager = resolvePackageManager(options);
  const hasSelection =
    options.backend !== undefined ||
    options.arch !== undefined ||
    options.architecture !== undefined ||
    options.frontend !== undefined ||
    options.database !== undefined ||
    options.db !== undefined;

  let config: StackConfiguration;
  const ciOverride = options.ci ? { provider: options.ci } : undefined;
  const qualityGateOverride =
    options.maxFileLines !== undefined || options.maxFnLines !== undefined
      ? normalizeQualityGate({ maxFileLines: options.maxFileLines, maxFnLines: options.maxFnLines })
      : undefined;

  if (options.preset) {
    if (hasSelection) {
      throw new Error(
        'Cannot combine --preset with selection options (--backend, --arch, --frontend, --database) in --dry-run. ' +
          'Choose a preset or explicit selections, not both.',
      );
    }
    const presetConfig = BUILTIN_PRESETS[options.preset];
    if (!presetConfig) {
      throw new Error(`Preset "${options.preset}" not found.`);
    }
    config = normalizeConfiguration({
      ...presetConfig,
      project: {
        ...presetConfig.project,
        name: options.name || presetConfig.project.name,
        packageManager: packageManager ?? presetConfig.project.packageManager,
      },
      ...(ciOverride ? { ci: ciOverride } : {}),
      ...(qualityGateOverride ? { qualityGate: qualityGateOverride } : {}),
    });
  } else if (hasSelection) {
    const selected = configurationFromSelection(options);
    config = normalizeConfiguration({
      ...selected,
      ...(ciOverride ? { ci: ciOverride } : {}),
      ...(qualityGateOverride ? { qualityGate: qualityGateOverride } : {}),
    });
  } else {
    // Bare --dry-run keeps the historical default preset. A package-manager
    // override still applies so the flag is never silently ignored.
    const presetConfig = BUILTIN_PRESETS['dotnet-clean-react'];
    config = normalizeConfiguration({
      ...presetConfig,
      project: {
        ...presetConfig.project,
        name: options.name || presetConfig.project.name,
        packageManager: packageManager ?? presetConfig.project.packageManager,
      },
      ...(ciOverride ? { ci: ciOverride } : {}),
      ...(qualityGateOverride ? { qualityGate: qualityGateOverride } : {}),
    });
  }

  const resolution = resolveCapabilities(config);
  // Exact composer output: the dry-run file list is what scaffoldStack
  // would write, not a hard-coded approximation.
  const { files } = collectScaffoldOperations(config, { aiContext: options.aiContext });
  return buildExecutionPlan(resolution, files);
}
