import { execFile } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type { StackConfiguration } from './configuration/schema.js';
import { normalizeConfiguration } from './configuration/normalizer.js';
import { resolveCapabilities } from './resolver/resolver.js';
import { generateManifest, serializeManifest } from './manifest/manifest.js';
import { getWorkspaceBaseOperations } from './composer/layers/workspace-base.js';
import { getDotnetCleanOperations } from './composer/layers/dotnet-clean.js';
import { getDotnetEfPostgresqlOperations } from './composer/layers/dotnet-ef-postgresql.js';
import { getDotnetEfSqlServerOperations } from './composer/layers/dotnet-ef-sqlserver.js';
import { getDotnetEfMySqlOperations } from './composer/layers/dotnet-ef-mysql.js';
import { getDotnetEfSqliteOperations } from './composer/layers/dotnet-ef-sqlite.js';
import { getDotnetMongoDbOperations } from './composer/layers/dotnet-mongodb.js';
import { getDotnetInMemoryOperations } from './composer/layers/dotnet-inmemory.js';
import { getNodePrismaOperations } from './composer/layers/node-prisma.js';
import { getNodeMongoOperations } from './composer/layers/node-mongodb.js';
import { getPythonSqlAlchemyOperations } from './composer/layers/python-sqlalchemy.js';
import { getPythonMongoOperations } from './composer/layers/python-mongodb.js';
import { getOpenApiClientOperations } from './composer/layers/openapi-client.js';
import { getReactViteOperations } from './composer/layers/react-vite.js';
import { getVueViteOperations } from './composer/layers/vue-vite.js';
import { getNextAppOperations } from './composer/layers/next-app.js';
import { getNuxtAppOperations } from './composer/layers/nuxt-app.js';
import { getNodeBackendOperations } from './composer/layers/node-backend.js';
import { getPythonBackendOperations } from './composer/layers/python-backend.js';
import { getGoldenBackendOperations } from './composer/layers/golden-backend.js';
import { getGoldenFrontendOperations } from './composer/layers/golden-frontend.js';
import { getGoldenWorkspaceOperations } from './composer/layers/golden-workspace.js';
import type { FileOperation } from './composer/operations.js';
import { applyOperations } from './composer/operations.js';
import { VirtualFileSystem } from './composer/virtual-fs.js';


/**
 * Defense in depth for direct scaffoldStack callers: never write into a
 * non-empty existing directory. The CLI preset path performs the same check
 * (plus project-name validation) before calling this function.
 */
export function assertScaffoldTargetIsAvailable(targetDir: string): void {
  if (!fs.existsSync(targetDir)) {
    return;
  }
  const targetStat = fs.lstatSync(targetDir);
  if (targetStat.isSymbolicLink()) {
    throw new Error(`Target path is a symbolic link and will not be followed: ${targetDir}`);
  }
  if (!targetStat.isDirectory()) {
    throw new Error(`Target path already exists and is not a directory: ${targetDir}`);
  }

  if (fs.readdirSync(targetDir).length > 0) {
    throw new Error(`Target directory already exists and is not empty: ${targetDir}`);
  }
}

/** Resolve a scaffold-relative path, rejecting anything outside targetDir. */
export function resolveScaffoldPath(targetDir: string, relativePath: string): string {
  if (path.isAbsolute(relativePath)) {
    throw new Error(`Scaffold path must be relative to the target directory: ${relativePath}`);
  }
  const target = path.resolve(targetDir);
  const fullPath = path.resolve(target, relativePath);
  const relative = path.relative(target, fullPath);
  if (relative.length === 0 || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`Scaffold path escapes the target directory: ${relativePath}`);
  }
  return fullPath;
}

export interface ScaffoldStackOptions {
  /** Emit the AI-context bundle in golden presets. Default true. */
  aiContext?: boolean;
}

export interface CollectedScaffold {
  normalizedConfig: StackConfiguration;
  resolution: ReturnType<typeof resolveCapabilities>;
  operations: FileOperation[];
  isGoldenCompleteBase: boolean;
  /** Exact relative file paths the scaffold will write, sorted. */
  files: string[];
  /** Composed virtual file entries `[relativePath, content]` ready to write. */
  entries: Array<[string, string]>;
}

/**
 * Compose every file operation for a configuration without touching
 * disk. This is the single source of truth shared by scaffoldStack
 * (which writes them) and the dry-run planner (which lists them), so
 * `--dry-run` output cannot drift from real scaffold output.
 */
export function collectScaffoldOperations(
  config: StackConfiguration,
  options: ScaffoldStackOptions = {},
): CollectedScaffold {
  const normalizedConfig = normalizeConfiguration(config);
  const normalizedConfigWithDb = normalizedConfig as typeof normalizedConfig & { database?: string };
  normalizedConfigWithDb.database = normalizedConfigWithDb.database ?? normalizedConfig.persistence?.database;

  const resolution = resolveCapabilities(normalizedConfig);
  const manifest = generateManifest(resolution);

  const operations: FileOperation[] = [];

  // Workspace Base
  operations.push(
    ...getWorkspaceBaseOperations(
      normalizedConfig.project.name,
      normalizedConfig.project.packageManager,
      normalizedConfigWithDb.database,
      normalizedConfig.frontend.framework,
      normalizedConfig.backend.runtime,
    ),
  );

  // Backend
  if (resolution.resolvedIds.includes('backend/aspnet-core') && resolution.resolvedIds.includes('architecture/clean')) {
    operations.push(
      ...getDotnetCleanOperations(
        normalizedConfig.project.name,
        normalizedConfigWithDb.database ?? 'postgresql',
      ),
    );
  }

  // Runnable backend entry (Node/Python presets previously had none)
  if (normalizedConfig.backend.runtime === 'node') {
    operations.push(...getNodeBackendOperations(normalizedConfig.backend.framework));
  } else if (normalizedConfig.backend.runtime === 'python') {
    operations.push(...getPythonBackendOperations(normalizedConfigWithDb.database ?? 'postgresql'));
  }

  // Database / Data Access Layer Dispatch
  if (normalizedConfig.backend.runtime === 'dotnet') {
    if (resolution.resolvedIds.includes('database/postgresql')) {
      operations.push(...getDotnetEfPostgresqlOperations());
    } else if (resolution.resolvedIds.includes('database/sqlserver')) {
      operations.push(...getDotnetEfSqlServerOperations());
    } else if (resolution.resolvedIds.includes('database/mysql')) {
      operations.push(...getDotnetEfMySqlOperations());
    } else if (resolution.resolvedIds.includes('database/sqlite')) {
      operations.push(...getDotnetEfSqliteOperations());
    } else if (resolution.resolvedIds.includes('database/mongodb')) {
      operations.push(...getDotnetMongoDbOperations());
    } else if (resolution.resolvedIds.includes('architecture/clean')) {
      // No database selected: the API still references Infrastructure,
      // so emit the in-memory persistence layer to keep it buildable.
      operations.push(...getDotnetInMemoryOperations());
    }
  } else if (normalizedConfig.backend.runtime === 'node') {
    if (resolution.resolvedIds.includes('database/postgresql')) {
      operations.push(...getNodePrismaOperations('postgresql'));
    } else if (resolution.resolvedIds.includes('database/sqlserver')) {
      operations.push(...getNodePrismaOperations('sqlserver'));
    } else if (resolution.resolvedIds.includes('database/mysql')) {
      operations.push(...getNodePrismaOperations('mysql'));
    } else if (resolution.resolvedIds.includes('database/sqlite')) {
      operations.push(...getNodePrismaOperations('sqlite'));
    } else if (resolution.resolvedIds.includes('database/mongodb')) {
      operations.push(...getNodeMongoOperations());
    }
  } else if (normalizedConfig.backend.runtime === 'python') {
    if (resolution.resolvedIds.includes('database/postgresql')) {
      operations.push(...getPythonSqlAlchemyOperations('postgresql'));
    } else if (resolution.resolvedIds.includes('database/sqlserver')) {
      operations.push(...getPythonSqlAlchemyOperations('sqlserver'));
    } else if (resolution.resolvedIds.includes('database/mysql')) {
      operations.push(...getPythonSqlAlchemyOperations('mysql'));
    } else if (resolution.resolvedIds.includes('database/sqlite')) {
      operations.push(...getPythonSqlAlchemyOperations('sqlite'));
    } else if (resolution.resolvedIds.includes('database/mongodb')) {
      operations.push(...getPythonMongoOperations());
    }
  }

  // Client & Frontend
  if (resolution.resolvedIds.includes('frontend/react')) {
    operations.push(...getOpenApiClientOperations());
    operations.push(...getReactViteOperations(normalizedConfig.project.packageManager));
  } else if (resolution.resolvedIds.includes('frontend/vue')) {
    operations.push(...getOpenApiClientOperations());
    operations.push(...getVueViteOperations(normalizedConfig.project.packageManager));
  } else if (resolution.resolvedIds.includes('frontend/next')) {
    operations.push(...getOpenApiClientOperations());
    operations.push(...getNextAppOperations(normalizedConfig.project.packageManager));
  } else if (resolution.resolvedIds.includes('frontend/nuxt')) {
    operations.push(...getOpenApiClientOperations());
    operations.push(...getNuxtAppOperations(normalizedConfig.project.packageManager));
  }

  // Golden complete base (Phase B): only the maintainer's .NET Clean
  // stack on PostgreSQL/SQLite with Vue/React/API-only gets the full
  // auth/DB/quality layer. Experimental presets keep scaffold-level
  // output and are not expanded.
  const goldenDatabase = normalizedConfigWithDb.database;
  const isGoldenCompleteBase =
    normalizedConfig.backend.runtime === 'dotnet' &&
    normalizedConfig.backend.architecture === 'clean' &&
    (goldenDatabase === 'postgresql' || goldenDatabase === 'sqlite') &&
    ['vue', 'react', 'none'].includes(normalizedConfig.frontend.framework);
  if (isGoldenCompleteBase) {
    operations.push(
      ...getGoldenBackendOperations(goldenDatabase as 'postgresql' | 'sqlite'),
    );
    if (normalizedConfig.frontend.framework === 'vue' || normalizedConfig.frontend.framework === 'react') {
      operations.push(
        ...getGoldenFrontendOperations(
          normalizedConfig.frontend.framework,
          normalizedConfig.project.packageManager,
        ),
      );
    }
    operations.push(
      ...getGoldenWorkspaceOperations({
        projectName: normalizedConfig.project.name,
        packageManager: normalizedConfig.project.packageManager,
        database: goldenDatabase as 'postgresql' | 'sqlite',
        frontend: normalizedConfig.frontend.framework as 'vue' | 'react' | 'none',
        aiContext: options.aiContext,
      }),
    );
  }

  // Manifest & Config
  operations.push({
    kind: 'createFile',
    path: '.template-p/manifest.json',
    content: serializeManifest(manifest),
  });
  operations.push({
    kind: 'createFile',
    path: 'template-p.config.json',
    content: JSON.stringify(normalizedConfig, null, 2) + '\n',
  });

  const vfs = new VirtualFileSystem();
  applyOperations(vfs, operations);

  const entries = [...vfs.entries()];

  return {
    normalizedConfig,
    resolution,
    operations,
    isGoldenCompleteBase,
    files: entries.map(([relPath]) => relPath).sort(),
    entries,
  };
}

export async function scaffoldStack(
  config: StackConfiguration,
  targetDir: string,
  options: ScaffoldStackOptions = {},
): Promise<void> {
  assertScaffoldTargetIsAvailable(targetDir);
  const { entries, isGoldenCompleteBase } = collectScaffoldOperations(config, options);

  // Validate every destination stays inside targetDir before writing any file.
  const writes = entries.map(([relPath, content]) => ({
    fullPath: resolveScaffoldPath(targetDir, relPath),
    content,
  }));

  // Write to disk
  for (const { fullPath, content } of writes) {
    await fsp.mkdir(path.dirname(fullPath), { recursive: true });
    await fsp.writeFile(fullPath, content, 'utf8');
  }

  if (isGoldenCompleteBase) {
    await initializeGitRepository(targetDir);
  }
}

/**
 * Golden projects start as a real git repository. A missing git binary
 * is a loud warning, not a scaffold failure: the files are complete and
 * the user can run `git init` themselves.
 */
async function initializeGitRepository(targetDir: string): Promise<void> {
  await new Promise<void>((resolve) => {
    execFile('git', ['init', '-q'], { cwd: targetDir }, (error) => {
      if (error) {
        console.warn(
          `Warning: could not initialize a git repository in ${targetDir} (${error.message}). Run "git init" there manually.`,
        );
      }
      resolve();
    });
  });
}
