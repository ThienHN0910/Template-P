import type { ResolutionResult } from '../resolver/resolver.js';
import type { ProjectManifest } from './types.js';
import { CLI_VERSION } from '../../version.js';

export function generateManifest(resolution: ResolutionResult): ProjectManifest {
  return {
    schemaVersion: 1,
    generatorVersion: CLI_VERSION,
    projectName: resolution.config.project.name,
    supportTier: resolution.supportTier,
    capabilities: resolution.orderedCapabilities.map((c) => c.id),
    configuration: resolution.config,
  };
}

export function serializeManifest(manifest: ProjectManifest): string {
  return JSON.stringify(manifest, null, 2) + '\n';
}
