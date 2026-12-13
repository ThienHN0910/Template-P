import type { StackConfiguration } from './schema.js';

export const BUILTIN_PRESETS: Record<string, StackConfiguration> = {
  'dotnet-clean-react': {
    schemaVersion: 1,
    project: { name: 'dotnet-clean-react', packageManager: 'pnpm' },
    backend: { runtime: 'dotnet', framework: 'aspnet-core', architecture: 'clean' },
    persistence: { database: 'postgresql', adapter: 'data-access/dotnet/ef-core/postgresql' },
    frontend: { framework: 'react', rendering: 'spa', styling: 'tailwind', features: ['theme'] },
    capabilities: {},
  },
  'dotnet-clean-vue': {
    schemaVersion: 1,
    project: { name: 'dotnet-clean-vue', packageManager: 'pnpm' },
    backend: { runtime: 'dotnet', framework: 'aspnet-core', architecture: 'clean' },
    persistence: { database: 'postgresql', adapter: 'data-access/dotnet/ef-core/postgresql' },
    frontend: { framework: 'vue', rendering: 'spa', styling: 'tailwind', features: ['theme', 'i18n'] },
    capabilities: {},
  },
  'node-fastify-clean-vue': {
    schemaVersion: 1,
    project: { name: 'node-fastify-clean-vue', packageManager: 'pnpm' },
    backend: { runtime: 'node', framework: 'fastify', architecture: 'clean' },
    persistence: { database: 'postgresql', adapter: 'data-access/node/prisma/postgresql' },
    frontend: { framework: 'vue', rendering: 'spa', styling: 'tailwind', features: ['theme', 'i18n'] },
    capabilities: {},
  },
  'fastapi-modular-react': {
    schemaVersion: 1,
    project: { name: 'fastapi-modular-react', packageManager: 'npm' },
    backend: { runtime: 'python', framework: 'fastapi', architecture: 'modular' },
    persistence: { database: 'postgresql', adapter: 'data-access/python/sqlalchemy/postgresql' },
    frontend: { framework: 'react', rendering: 'spa', styling: 'tailwind', features: ['theme'] },
    capabilities: {},
  },
  'dotnet-clean-api': {
    schemaVersion: 1,
    project: { name: 'dotnet-clean-api', packageManager: 'pnpm' },
    backend: { runtime: 'dotnet', framework: 'aspnet-core', architecture: 'clean' },
    persistence: { database: 'postgresql', adapter: 'data-access/dotnet/ef-core/postgresql' },
    frontend: { framework: 'none', rendering: 'none', styling: 'none', features: [] },
    capabilities: {},
  },
  'node-express-clean-next': {
    schemaVersion: 1,
    project: { name: 'node-express-clean-next', packageManager: 'pnpm' },
    backend: { runtime: 'node', framework: 'express', architecture: 'clean' },
    persistence: { database: 'mongodb', adapter: 'data-access/node/mongodb' },
    frontend: { framework: 'next', rendering: 'hybrid', styling: 'tailwind', features: ['theme'] },
    capabilities: {},
  },
  'fastapi-modular-nuxt': {
    schemaVersion: 1,
    project: { name: 'fastapi-modular-nuxt', packageManager: 'pnpm' },
    backend: { runtime: 'python', framework: 'fastapi', architecture: 'modular' },
    persistence: { database: 'sqlite', adapter: 'data-access/python/sqlalchemy/sqlite' },
    frontend: { framework: 'nuxt', rendering: 'hybrid', styling: 'tailwind', features: ['theme'] },
    capabilities: {},
  },
};

/**
 * Golden presets: the maintainer's own stack, verified end to end in CI
 * (scaffold -> install -> build -> run -> health). Everything else is
 * experimental/frozen: shipped as-is, not actively developed, and slated
 * for removal at the next major version. New work (complete base, AI
 * context) lands on the golden presets first.
 */
export const GOLDEN_PRESETS = ['dotnet-clean-vue', 'dotnet-clean-react', 'dotnet-clean-api'] as const;

export const EXPERIMENTAL_PRESETS = Object.keys(BUILTIN_PRESETS).filter(
  (name) => !(GOLDEN_PRESETS as readonly string[]).includes(name),
);
