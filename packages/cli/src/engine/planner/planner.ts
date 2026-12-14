import type { ResolutionResult } from '../resolver/resolver.js';
import type { ExecutionPlan } from './types.js';

/**
 * Build the dry-run execution plan. When `filesToCreate` is supplied
 * (the exact composer output from collectScaffoldOperations) it is
 * used verbatim, so the plan lists precisely what a real scaffold
 * would write. The fallback keeps the historical minimal list for
 * callers that only have a resolution.
 */
export function buildExecutionPlan(
  resolution: ResolutionResult,
  filesToCreate?: string[],
): ExecutionPlan {
  const files = filesToCreate ?? [
    'template-p.config.json',
    '.template-p/manifest.json',
    '.gitignore',
    'README.md',
    ...(resolution.config.frontend.framework !== 'none' ? ['package.json'] : []),
  ];

  const commands = [
    {
      command: resolution.config.project.packageManager,
      args: ['install'],
      purpose: 'Install workspace dependencies',
    },
  ];

  return {
    projectName: resolution.config.project.name,
    supportTier: resolution.supportTier,
    ciProvider: resolution.config.ci?.provider,
    qualityGate: resolution.config.qualityGate,
    plannedCapabilities: resolution.orderedCapabilities.map((c) => c.id),
    filesToCreate: files,
    commands,
    warnings: [],
  };
}
