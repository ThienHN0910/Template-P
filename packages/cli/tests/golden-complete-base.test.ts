import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { scaffoldStack } from '../src/engine/scaffolder.js';
import { BUILTIN_PRESETS } from '../src/engine/configuration/presets.js';
import type { StackConfiguration } from '../src/engine/configuration/schema.js';

async function scaffold(config: StackConfiguration): Promise<string> {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'template-p-golden-base-'));
  const target = path.join(dir, 'app');
  await scaffoldStack(structuredClone(config), target);
  return target;
}

function read(target: string, relative: string): string {
  return fs.readFileSync(path.join(target, relative), 'utf8');
}

function exists(target: string, relative: string): boolean {
  return fs.existsSync(path.join(target, relative));
}

describe('golden complete base', () => {
  it('dotnet-clean-vue emits DB, auth, quality, docker, and AI files', async () => {
    const target = await scaffold(BUILTIN_PRESETS['dotnet-clean-vue']);

    for (const file of [
      '.github/workflows/ci.yml',
      '.editorconfig',
      'AGENTS.md',
      'CLAUDE.md',
      'global.json',
      'infra/compose.yaml',
      'apps/backend/Dockerfile',
      'apps/frontend/Dockerfile',
      'apps/backend/src/Domain/Entities/User.cs',
      'apps/backend/src/API/Controllers/AuthController.cs',
      'apps/backend/src/API/Auth/JwtTokenService.cs',
      'apps/backend/src/Infrastructure/Persistence/Repositories/Repositories.cs',
      'apps/backend/tests/API.Tests/AuthFlowTests.cs',
      'apps/frontend/src/router.ts',
      'apps/frontend/src/views/LoginView.vue',
      'apps/frontend/src/views/RegisterView.vue',
      'apps/frontend/src/views/DashboardView.vue',
      'apps/frontend/src/stores/auth.ts',
      'packages/api-client/src/index.ts',
    ]) {
      expect(exists(target, file), file).toBe(true);
    }
    expect(exists(target, '.git')).toBe(true);

    const migrations = fs.readdirSync(
      path.join(target, 'apps/backend/src/Infrastructure.Migrations.PostgreSQL/Migrations'),
    );
    expect(migrations.some((file) => file.endsWith('_InitialCreate.cs'))).toBe(true);
    expect(migrations).toContain('ApplicationDbContextModelSnapshot.cs');

    const program = read(target, 'apps/backend/src/API/Program.cs');
    const extensions = read(target, 'apps/backend/src/API/Extensions/ServiceCollectionExtensions.cs');
    const seeder = read(target, 'apps/backend/src/Infrastructure/Persistence/DatabaseSeeder.cs');
    expect(extensions).toContain('UseNpgsql');
    expect(extensions).toContain('AddJwtBearer');
    expect(program).toContain('MigrateAsync');
    expect(program).not.toContain('EnsureCreatedAsync');
    expect(seeder).toContain('SEED_ADMIN_EMAIL');

    const compose = read(target, 'infra/compose.yaml');
    expect(compose).toContain('postgres:');
    expect(compose).toContain('migrate:');
    expect(compose).toContain('backend:');
    expect(compose).toContain('frontend:');
    expect(compose).toContain('JWT_KEY');

    const env = read(target, '.env.example');
    expect(env).toContain('JWT_KEY=');
    expect(env).toContain('SEED_ADMIN_EMAIL=');
    expect(env).toContain('VITE_API_BASE_URL=');

    const rootPackage = JSON.parse(read(target, 'package.json'));
    expect(rootPackage.scripts['db:migrate']).toContain('--migrate');
    expect(rootPackage.scripts['db:seed']).toContain('--seed');
    expect(rootPackage.scripts.test).toContain('test:backend');
    expect(rootPackage.scripts.lint).toContain('lint:frontend');

    const frontendPackage = JSON.parse(read(target, 'apps/frontend/package.json'));
    expect(frontendPackage.dependencies['vue-router']).toBeDefined();
    expect(frontendPackage.dependencies.pinia).toBeDefined();
    expect(frontendPackage.devDependencies.typescript).toMatch(/^\^6\./);
    expect(read(target, 'apps/frontend/src/router.ts')).toContain('beforeEach');
    expect(read(target, 'packages/api-client/src/index.ts')).toContain('/api/v1/auth/login');
  });

  it('dotnet-clean-react emits router, auth pages, and tests', async () => {
    const target = await scaffold(BUILTIN_PRESETS['dotnet-clean-react']);

    for (const file of [
      'apps/frontend/src/App.tsx',
      'apps/frontend/src/auth.tsx',
      'apps/frontend/src/pages/LoginPage.tsx',
      'apps/frontend/src/pages/RegisterPage.tsx',
      'apps/frontend/src/pages/DashboardPage.tsx',
      'apps/frontend/src/App.test.tsx',
      'apps/frontend/eslint.config.js',
    ]) {
      expect(exists(target, file), file).toBe(true);
    }

    const frontendPackage = JSON.parse(read(target, 'apps/frontend/package.json'));
    expect(frontendPackage.dependencies['react-router-dom']).toBeDefined();
    expect(frontendPackage.scripts.test).toContain('vitest');
    expect(frontendPackage.scripts.lint).toContain('eslint');
    expect(read(target, 'apps/frontend/src/App.tsx')).toContain('ProtectedRoute');
  });

  it('dotnet-clean-api stays API-only but still gets the complete backend base', async () => {
    const target = await scaffold(BUILTIN_PRESETS['dotnet-clean-api']);

    expect(exists(target, 'apps/frontend')).toBe(false);
    expect(exists(target, 'packages/api-client')).toBe(false);
    expect(exists(target, 'apps/backend/src/API/Controllers/AuthController.cs')).toBe(true);
    expect(exists(target, '.github/workflows/ci.yml')).toBe(true);
    expect(exists(target, 'AGENTS.md')).toBe(true);

    const rootPackage = JSON.parse(read(target, 'package.json'));
    expect(rootPackage.scripts['dev:frontend']).toBeUndefined();
    expect(rootPackage.scripts['test:backend']).toContain('dotnet test');
  });

  it('sqlite golden configuration uses the SQLite migration and compose volume', async () => {
    const config = structuredClone(BUILTIN_PRESETS['dotnet-clean-api']);
    config.persistence = {
      database: 'sqlite',
      adapter: 'data-access/dotnet/ef-core/sqlite',
    };
    const target = await scaffold(config);

    expect(read(target, 'apps/backend/src/API/Program.cs')).toContain('"SQLite"');
    expect(read(target, '.env.example')).toContain('DATABASE_PROVIDER=SQLite');
    expect(read(target, 'infra/compose.yaml')).toContain('/data/app.db');
    const snapshot = read(
      target,
      'apps/backend/src/Infrastructure.Migrations.SQLite/Migrations/ApplicationDbContextModelSnapshot.cs',
    );
    expect(snapshot).toContain('HasColumnType("TEXT")');
    expect(snapshot).not.toContain('Npgsql');
  });

  it('experimental presets do not receive the golden complete-base layer', async () => {
    const target = await scaffold(BUILTIN_PRESETS['node-fastify-clean-vue']);

    expect(exists(target, 'apps/backend/src/API/Controllers/AuthController.cs')).toBe(false);
    expect(exists(target, '.github/workflows/ci.yml')).toBe(false);
    expect(exists(target, 'AGENTS.md')).toBe(false);
    expect(exists(target, 'apps/frontend/src/router.ts')).toBe(false);
  });
});
