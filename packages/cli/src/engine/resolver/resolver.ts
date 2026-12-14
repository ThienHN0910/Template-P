import type { StackConfiguration } from '../configuration/schema.js';
import type { CapabilityDefinition, SupportTier } from '../registry/types.js';
import { CapabilityRegistry, getBuiltinRegistry } from '../registry/registry.js';
import { topologicalSortCapabilities } from './graph.js';

export interface ResolutionResult {
  config: StackConfiguration;
  resolvedIds: string[];
  orderedCapabilities: CapabilityDefinition[];
  supportTier: SupportTier;
}

export function resolveCapabilities(
  config: StackConfiguration,
  registry: CapabilityRegistry = getBuiltinRegistry(),
): ResolutionResult {
  const selectedIds = new Set<string>();

  selectedIds.add(`runtime/${config.backend.runtime}`);
  selectedIds.add(`backend/${config.backend.framework}`);
  selectedIds.add(`architecture/${config.backend.architecture}`);
  selectedIds.add(`database/${config.persistence.database}`);
  selectedIds.add(`frontend/${config.frontend.framework}`);

  if (config.capabilities.storage === 's3') selectedIds.add('storage/s3');
  if (config.capabilities.cache === 'redis') selectedIds.add('cache/redis');
  if (config.capabilities.email === 'smtp') selectedIds.add('email/smtp');
  if (config.capabilities.observability === 'otel') selectedIds.add('observability/otel');
  if (config.capabilities.loadBalancer) selectedIds.add('infra/lb');
  if (config.ci?.provider === 'github' || config.ci?.provider === 'both') selectedIds.add('ci/github');
  if (config.ci?.provider === 'gitlab' || config.ci?.provider === 'both') selectedIds.add('ci/gitlab');

  // Resolve dependencies transitively
  const queue = Array.from(selectedIds);
  while (queue.length > 0) {
    const id = queue.shift()!;
    const def = registry.get(id);
    if (!def) {
      throw new Error(`Unknown capability "${id}" required by configuration.`);
    }

    for (const dep of def.dependencies) {
      if (!selectedIds.has(dep.id)) {
        selectedIds.add(dep.id);
        queue.push(dep.id);
      }
    }
  }

  const selectedCapabilities = Array.from(selectedIds).map((id) => registry.get(id)!);
  const providedContracts = new Set(selectedCapabilities.flatMap((cap) => cap.provides));

  // Verify required contracts are satisfied
  for (const cap of selectedCapabilities) {
    for (const req of cap.requires) {
      if (!providedContracts.has(req.target)) {
        throw new Error(
          `Capability "${cap.id}" requires contract "${req.target}", which is not provided by the configuration.`,
        );
      }
    }
  }

  // Check conflicts
  for (const cap of selectedCapabilities) {
    for (const conflict of cap.conflicts) {
      if (selectedIds.has(conflict.target)) {
        throw new Error(
          `Capability conflict: "${cap.id}" conflicts with "${conflict.target}".`,
        );
      }
    }
  }

  // Calculate support tier
  let supportTier: SupportTier = 'verified';
  if (selectedCapabilities.some((c) => c.support === 'deprecated')) {
    supportTier = 'deprecated';
  } else if (selectedCapabilities.some((c) => c.support === 'experimental')) {
    supportTier = 'experimental';
  }

  const orderedCapabilities = topologicalSortCapabilities(selectedCapabilities);

  return {
    config,
    resolvedIds: Array.from(selectedIds),
    orderedCapabilities,
    supportTier,
  };
}
