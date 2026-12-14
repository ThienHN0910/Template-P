import { BUILTIN_PRESETS, GOLDEN_PRESETS } from '../configuration/presets.js';
import { getBuiltinRegistry } from '../registry/registry.js';
import type { CapabilityDefinition, SupportTier } from '../registry/types.js';

export interface PresetCatalogItem {
  name: string;
  supportTier: SupportTier;
  runtime: string;
  database: string;
  frontend: string;
}

export interface CatalogListing {
  presets: PresetCatalogItem[];
  capabilities: CapabilityDefinition[];
}

export function listCatalog(): CatalogListing {
  const goldenSet = new Set<string>(GOLDEN_PRESETS);
  const presets: PresetCatalogItem[] = Object.entries(BUILTIN_PRESETS).map(([name, cfg]) => ({
    name,
    supportTier: goldenSet.has(name) ? 'verified' : 'experimental',
    runtime: cfg.backend.runtime,
    database: cfg.persistence.database,
    frontend: cfg.frontend.framework,
  }));
  const capabilities = getBuiltinRegistry().list();
  return { presets, capabilities };
}

export function formatListText(catalog: CatalogListing): string {
  const lines: string[] = ['Built-in Presets:'];
  for (const preset of catalog.presets) {
    lines.push(
      `  - ${preset.name} [${preset.supportTier}] (${preset.runtime} + ${preset.database} + ${preset.frontend})`,
    );
  }
  lines.push('', 'Registered Capabilities:');
  for (const cap of catalog.capabilities) {
    const desc = cap.description ? ` - ${cap.description}` : '';
    lines.push(`  - ${cap.id} [${cap.support}] (${cap.kind})${desc}`);
  }
  return lines.join('\n');
}

export function explainCapability(id: string): CapabilityDefinition {
  const cap = getBuiltinRegistry().get(id);
  if (!cap) {
    throw new Error(`Unknown capability "${id}". Run "create-template list" to see valid IDs.`);
  }
  return cap;
}

export function formatExplainText(cap: CapabilityDefinition): string {
  const lines = [
    `Capability: ${cap.id}`,
    `Version: ${cap.version}`,
    `Kind: ${cap.kind}`,
    `Support Tier: ${cap.support}`,
    ...(cap.description ? [`Description: ${cap.description}`] : []),
    `Provides: ${cap.provides.join(', ') || '(none)'}`,
    `Requires: ${cap.requires.map((r) => r.target).join(', ') || '(none)'}`,
    `Conflicts: ${cap.conflicts.map((c) => c.target).join(', ') || '(none)'}`,
    `Dependencies: ${cap.dependencies.map((d) => d.id).join(', ') || '(none)'}`,
    `Runtime Requirements: ${
      cap.runtimeRequirements.map((r) => `${r.name} >= ${r.minVersion}`).join(', ') || '(none)'
    }`,
  ];
  return lines.join('\n');
}
