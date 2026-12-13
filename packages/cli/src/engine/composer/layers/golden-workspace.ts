import type { FileOperation } from '../operations.js';
import { DOCKER_IMAGES, NPM_VERSIONS } from '../../../versions.js';
import { buildAiContextExtraFiles } from '../../../ai-context.js';
import { escapeForDoubleQuotes } from './workspace-base.js';

/**
 * Golden-path workspace layer for .NET presets.
 *
 * Applied after `workspace-base`, so these operations override the generic
 * root files (package.json, .env.example, .gitignore, infra/compose.yaml,
 * README.md) with versions that know about the golden backend contract:
 *
 * - API on port 5000, health at GET /api/health
 * - Auth: POST /api/v1/auth/register, POST /api/v1/auth/login, GET /api/v1/auth/me
 * - Migrations: `dotnet run --project apps/backend/src/API/API.csproj -- --migrate`
 * - Seed:       `dotnet run --project apps/backend/src/API/API.csproj -- --seed`
 * - Env: CONNECTION_STRING, JWT_KEY (>= 32 chars), JWT_ISSUER, JWT_AUDIENCE,
 *   CORS_ALLOWED_ORIGINS, optional SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD
 * - Backend tests: apps/backend/tests/API.Tests/API.Tests.csproj (in Backend.sln)
 * - Frontend on port 3000 with build/test/lint/format:check scripts and
 *   VITE_API_BASE_URL (empty = dev-server proxy to the API)
 */

export interface GoldenWorkspaceOptions {
  projectName: string;
  packageManager: string;
  database: 'postgresql' | 'sqlite';
  frontend: 'vue' | 'react' | 'none';
  /** Emit the AI-context bundle (AGENTS/CLAUDE/skills/MCP). Default true. */
  aiContext?: boolean;
}

const API_PROJECT = 'apps/backend/src/API/API.csproj';
const BACKEND_SOLUTION = 'apps/backend/Backend.sln';
const COMPOSE_FILE = 'infra/compose.yaml';
// The compose file lives in infra/, so Compose would look for .env next to
// it; --env-file pins interpolation to the repo-root .env the README sets up.
const COMPOSE_CMD = `docker compose --env-file .env -f ${COMPOSE_FILE}`;
const PNPM_VERSION = '11.15.1';

function lines(...content: string[]): string {
  return content.join('\n') + '\n';
}

export function getGoldenWorkspaceOperations(options: GoldenWorkspaceOptions): FileOperation[] {
  const { projectName, database, frontend } = options;
  const isNpm = options.packageManager === 'npm';
  const isPnpm = options.packageManager === 'pnpm';
  const hasFrontend = frontend !== 'none';
  const isPostgres = database === 'postgresql';

  // `pnpm <script>` / `npm run <script>` for root scripts.
  const pmRun = isNpm ? 'npm run' : 'pnpm';
  const installCommand = isNpm ? 'npm install' : 'pnpm install';
  // Run a script inside the frontend workspace package.
  const frontendRun = (script: string): string =>
    isNpm ? `npm run ${script} --workspace=@project/frontend` : `pnpm --filter @project/frontend ${script}`;

  const backendDev = `dotnet run --project ${API_PROJECT}`;
  const frontendDev = frontendRun('dev');

  const operations: FileOperation[] = [
    {
      kind: 'createFile',
      path: 'package.json',
      content: buildRootPackageJson({ projectName, isNpm, isPnpm, hasFrontend, isPostgres, pmRun, backendDev, frontendDev, frontendRun }),
    },
    { kind: 'createFile', path: '.env.example', content: buildEnvExample(projectName, isPostgres, hasFrontend) },
    { kind: 'createFile', path: '.gitignore', content: GITIGNORE },
    { kind: 'createFile', path: '.dockerignore', content: DOCKERIGNORE },
    { kind: 'createFile', path: '.editorconfig', content: EDITORCONFIG },
    { kind: 'createFile', path: '.gitattributes', content: GITATTRIBUTES },
    { kind: 'createFile', path: '.prettierrc.json', content: PRETTIER_CONFIG },
    { kind: 'createFile', path: '.prettierignore', content: PRETTIER_IGNORE },
    { kind: 'createFile', path: COMPOSE_FILE, content: buildCompose(projectName, isPostgres, hasFrontend) },
    { kind: 'createFile', path: 'apps/backend/Dockerfile', content: BACKEND_DOCKERFILE },
    { kind: 'createFile', path: '.github/workflows/ci.yml', content: buildCi(isNpm, hasFrontend, pmRun) },
    ...(options.aiContext === false
      ? []
      : [
          {
            kind: 'createFile' as const,
            path: 'AGENTS.md',
            content: buildAgentsMd({ projectName, database, frontend, hasFrontend, isPostgres, pmRun, installCommand }),
          },
          { kind: 'createFile' as const, path: 'CLAUDE.md', content: buildClaudeMd(projectName) },
        ]),
    {
      kind: 'createFile',
      path: 'README.md',
      content: buildReadme({ projectName, database, frontend, hasFrontend, isPostgres, pmRun, installCommand }),
    },
  ];

  if (isPnpm) {
    // Emitted here as well as in workspace-base so the golden workspace is
    // self-contained if the base layer is ever skipped for golden presets.
    operations.push({
      kind: 'createFile',
      path: 'pnpm-workspace.yaml',
      content: lines("packages:", "  - 'apps/*'", "  - 'packages/*'", 'allowBuilds:', '  esbuild: true'),
    });
  }

  if (hasFrontend) {
    operations.push(
      { kind: 'createFile', path: 'apps/frontend/Dockerfile', content: buildFrontendDockerfile(isNpm) },
      { kind: 'createFile', path: 'apps/frontend/nginx.conf', content: FRONTEND_NGINX_CONF },
    );
  }

  // AI-native bundle (Phase C): Cursor/Copilot pointers, pinned MCP
  // config, and six curated skills. AGENTS.md/CLAUDE.md above are the
  // tailored guides; the same bundle is available for existing
  // projects via `--ai-context`.
  if (options.aiContext !== false) {
    operations.push(
      ...buildAiContextExtraFiles({
        projectName,
        frontend,
        database,
        packageManager: options.packageManager,
        golden: true,
      }).map((file) => ({ kind: 'createFile' as const, path: file.path, content: file.content })),
    );
  }

  return operations;
}

interface RootPackageJsonArgs {
  projectName: string;
  isNpm: boolean;
  isPnpm: boolean;
  hasFrontend: boolean;
  isPostgres: boolean;
  pmRun: string;
  backendDev: string;
  frontendDev: string;
  frontendRun: (script: string) => string;
}

function buildRootPackageJson(args: RootPackageJsonArgs): string {
  const { projectName, isNpm, isPnpm, hasFrontend, isPostgres, pmRun, backendDev, frontendDev, frontendRun } = args;

  const scripts: Record<string, string> = {
    dev: hasFrontend
      ? `concurrently -n "BE,FE" "${escapeForDoubleQuotes(backendDev)}" "${escapeForDoubleQuotes(frontendDev)}"`
      : backendDev,
    'dev:backend': backendDev,
    ...(hasFrontend ? { 'dev:frontend': frontendDev } : {}),
    build: hasFrontend ? `${pmRun} build:backend && ${pmRun} build:frontend` : `${pmRun} build:backend`,
    'build:backend': `dotnet build ${BACKEND_SOLUTION} --configuration Release`,
    ...(hasFrontend ? { 'build:frontend': frontendRun('build') } : {}),
    test: hasFrontend ? `${pmRun} test:backend && ${pmRun} test:frontend` : `${pmRun} test:backend`,
    'test:backend': `dotnet test ${BACKEND_SOLUTION}`,
    ...(hasFrontend ? { 'test:frontend': frontendRun('test') } : {}),
    // Without a frontend there is no ESLint target; the Prettier check is
    // the lint gate for the remaining config/docs files.
    lint: hasFrontend ? `${pmRun} lint:frontend` : 'prettier --check .',
    ...(hasFrontend ? { 'lint:frontend': frontendRun('lint') } : {}),
    format: 'prettier --write .',
    'format:check': 'prettier --check .',
    'db:migrate': `dotnet run --project ${API_PROJECT} -- --migrate`,
    'db:seed': `dotnet run --project ${API_PROJECT} -- --seed`,
    'docker:up': `${COMPOSE_CMD} up --build -d`,
    'docker:down': `${COMPOSE_CMD} down`,
    'docker:logs': `${COMPOSE_CMD} logs -f`,
    // Local-dev database only (the full stack is docker:up). SQLite needs
    // no infrastructure service, so the aliases only exist for PostgreSQL.
    ...(isPostgres
      ? {
          'infra:up': `${COMPOSE_CMD} up -d postgres`,
          'infra:down': `${COMPOSE_CMD} stop postgres`,
        }
      : {}),
  };

  const rootPackageJson: Record<string, unknown> = {
    name: projectName,
    version: '1.0.0',
    private: true,
    type: 'module',
    ...(isPnpm ? { packageManager: `pnpm@${PNPM_VERSION}` } : {}),
    // npm reads workspaces from package.json; pnpm uses pnpm-workspace.yaml.
    ...(isNpm ? { workspaces: ['apps/*', 'packages/*'] } : {}),
    engines: { node: '>=22' },
    scripts,
    devDependencies: {
      concurrently: NPM_VERSIONS.concurrently,
      eslint: NPM_VERSIONS.eslint,
      prettier: NPM_VERSIONS.prettier,
      typescript: NPM_VERSIONS.typescript,
    },
  };

  return JSON.stringify(rootPackageJson, null, 2) + '\n';
}

function buildEnvExample(projectName: string, isPostgres: boolean, hasFrontend: boolean): string {
  const content: string[] = [
    '# Copy this file to .env and adjust the values for your machine.',
    '# .env is git-ignored and must never be committed. The values below are',
    '# development placeholders only - use real secrets outside local dev.',
    '# Keep values containing spaces or semicolons quoted so the file can',
    '# also be sourced from a shell (see README local development).',
    '',
    `PROJECT_NAME=${projectName}`,
    '',
  ];

  if (isPostgres) {
    content.push(
      '# PostgreSQL. DB_* configure the docker compose postgres service and',
      '# are interpolated into the backend container connection string.',
      'DB_HOST=localhost',
      'DB_PORT=5432',
      'DB_NAME=appdb',
      'DB_USER=postgres',
      'DB_PASSWORD=change-me',
      '',
      '# Backend connection string for local (non-Docker) runs. Keep the',
      '# password in sync with DB_PASSWORD above.',
      'DATABASE_PROVIDER=PostgreSQL',
      'CONNECTION_STRING="Host=localhost;Port=5432;Database=appdb;Username=postgres;Password=change-me"',
      '',
    );
  } else {
    content.push(
      '# Backend connection string for local (non-Docker) runs. The SQLite',
      '# file is created relative to the working directory (repo root when',
      '# started through the root scripts) and is git-ignored.',
      'DATABASE_PROVIDER=SQLite',
      'CONNECTION_STRING="Data Source=app.db"',
      '',
    );
  }

  content.push(
    '# JWT signing key. Must be at least 32 characters. Replace the',
    '# placeholder before deploying anywhere, and keep it secret.',
    'JWT_KEY=change-me-dev-only-at-least-32-characters',
    `JWT_ISSUER=${projectName}`,
    `JWT_AUDIENCE=${projectName}-client`,
    '',
    '# Comma-separated browser origins allowed to call the API.',
    'CORS_ALLOWED_ORIGINS=http://localhost:3000',
    '',
    '# Optional seed admin, created by the seed command (db:seed / --seed).',
    '# Leave blank to skip admin seeding.',
    'SEED_ADMIN_EMAIL=',
    'SEED_ADMIN_PASSWORD=',
  );

  if (hasFrontend) {
    content.push(
      '',
      '# Frontend API base URL, baked in at build time. Leave empty to use',
      '# the dev-server proxy to http://localhost:5000. Docker Compose reads',
      '# this from the root .env as a build arg; for a local override set it',
      '# in apps/frontend/.env instead (see apps/frontend/.env.example).',
      'VITE_API_BASE_URL=',
    );
  }

  return lines(...content);
}

const GITIGNORE = lines(
  '# Environment / secrets',
  '.env',
  '.env.*',
  '!.env.example',
  '',
  '# Node',
  'node_modules/',
  'dist/',
  'build/',
  '.vite/',
  '*.tsbuildinfo',
  'coverage/',
  '.nyc_output/',
  'npm-debug.log*',
  'pnpm-debug.log*',
  '',
  '# .NET',
  'bin/',
  'obj/',
  'TestResults/',
  '*.user',
  '*.suo',
  '*.userosscache',
  '*.sln.docstates',
  '[Dd]ebug/',
  '[Rr]elease/',
  'artifacts/',
  '',
  '# Databases',
  '*.db',
  '*.db-shm',
  '*.db-wal',
  '*.sqlite',
  '*.sqlite3',
  '',
  '# Editors / OS',
  '.vs/',
  '.vscode/*',
  '!.vscode/extensions.json',
  '.idea/',
  '.DS_Store',
  'Thumbs.db',
  '',
  '# Logs / misc',
  'logs/',
  '*.log',
  '.cache/',
);

const DOCKERIGNORE = lines(
  '.git',
  '.github',
  '.env',
  '.env.*',
  '!.env.example',
  '**/node_modules',
  '**/dist',
  '**/bin',
  '**/obj',
  '**/TestResults',
  '**/coverage',
  '*.db',
  '*.db-shm',
  '*.db-wal',
  '*.log',
  '.vs',
  '.vscode',
  '.idea',
);

const EDITORCONFIG = lines(
  'root = true',
  '',
  '[*]',
  'charset = utf-8',
  'end_of_line = lf',
  'insert_final_newline = true',
  'trim_trailing_whitespace = true',
  'indent_style = space',
  'indent_size = 2',
  '',
  '[*.{cs,csx}]',
  'indent_size = 4',
  '',
  '[*.{sln,csproj,props,targets,xml,json}]',
  'indent_size = 2',
  '',
  '[*.md]',
  'trim_trailing_whitespace = false',
  '',
  '[{Dockerfile,*.dockerfile}]',
  'indent_size = 4',
  '',
  '[*.{bat,cmd,ps1}]',
  'end_of_line = crlf',
);

const GITATTRIBUTES = lines(
  '* text=auto eol=lf',
  '*.sh text eol=lf',
  '*.{bat,cmd,ps1} text eol=crlf',
  '*.png binary',
  '*.jpg binary',
  '*.jpeg binary',
  '*.gif binary',
  '*.ico binary',
  '*.pdf binary',
  '*.db binary',
  '*.sqlite binary',
);

const PRETTIER_CONFIG =
  JSON.stringify(
    {
      semi: true,
      singleQuote: true,
      trailingComma: 'all',
      printWidth: 100,
      tabWidth: 2,
      endOfLine: 'lf',
    },
    null,
    2,
  ) + '\n';

const PRETTIER_IGNORE = lines(
  'node_modules',
  'dist',
  'build',
  'coverage',
  'bin',
  'obj',
  'TestResults',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'package-lock.json',
  '*.db',
  '*.min.js',
  '*.min.css',
  '.template-p/',
  'template-p.config.json',
  'infra/compose.yaml',
  '.github/workflows/ci.yml',
  'apps/backend/src/API/appsettings.json',
  'apps/backend/src/API/appsettings.Development.json',
);

function buildCompose(projectName: string, isPostgres: boolean, hasFrontend: boolean): string {
  // Backend environment shared by the migrate init service and the API.
  // In Docker the API always talks to the compose network, so the
  // connection string is built here instead of reusing the host-oriented
  // CONNECTION_STRING from .env.
  const backendEnvironment = (indent: string): string[] => [
    indent + 'ASPNETCORE_ENVIRONMENT: ${ASPNETCORE_ENVIRONMENT:-Production}',
    indent + `DATABASE_PROVIDER: ${isPostgres ? 'PostgreSQL' : 'SQLite'}`,
    isPostgres
      ? indent +
        'CONNECTION_STRING: Host=postgres;Port=5432;Database=${DB_NAME:-appdb};Username=${DB_USER:-postgres};Password=${DB_PASSWORD:?DB_PASSWORD is required - set it in .env}'
      : indent + 'CONNECTION_STRING: Data Source=/data/app.db',
    indent + 'JWT_KEY: ${JWT_KEY:?JWT_KEY is required - set a value of at least 32 characters in .env}',
    indent + 'JWT_ISSUER: ${JWT_ISSUER:-' + projectName + '}',
    indent + 'JWT_AUDIENCE: ${JWT_AUDIENCE:-' + projectName + '-client}',
    indent + 'CORS_ALLOWED_ORIGINS: ${CORS_ALLOWED_ORIGINS:-http://localhost:3000}',
    indent + 'SEED_ADMIN_EMAIL: ${SEED_ADMIN_EMAIL:-}',
    indent + 'SEED_ADMIN_PASSWORD: ${SEED_ADMIN_PASSWORD:-}',
  ];

  const backendBuild = (indent: string): string[] => [
    indent + 'build:',
    indent + '  context: ..',
    indent + '  dockerfile: apps/backend/Dockerfile',
    indent + `image: ${projectName}-backend:latest`,
  ];

  const sqliteVolume = (indent: string): string[] =>
    isPostgres ? [] : [indent + 'volumes:', indent + '  - app-data:/data'];

  const content: string[] = [
    '# Full-stack docker compose for local development and demos.',
    '# Requires a .env file at the repo root (see .env.example); the root',
    '# scripts pass --env-file .env because this file lives in infra/.',
    '# The migrate service applies EF Core migrations and exits; the API',
    '# only starts after it completes successfully.',
    'services:',
  ];

  if (isPostgres) {
    content.push(
      '  postgres:',
      `    image: ${DOCKER_IMAGES.postgres}`,
      '    restart: unless-stopped',
      '    environment:',
      '      POSTGRES_DB: ${DB_NAME:-appdb}',
      '      POSTGRES_USER: ${DB_USER:-postgres}',
      '      POSTGRES_PASSWORD: ${DB_PASSWORD:?DB_PASSWORD is required - set it in .env}',
      '    ports:',
      '      - "${DB_PORT:-5432}:5432"',
      '    volumes:',
      '      - pgdata:/var/lib/postgresql/data',
      '    healthcheck:',
      '      test: ["CMD-SHELL", "pg_isready -U $$POSTGRES_USER -d $$POSTGRES_DB"]',
      '      interval: 5s',
      '      timeout: 5s',
      '      retries: 10',
      '',
    );
  }

  content.push(
    '  migrate:',
    ...backendBuild('    '),
    '    command: ["--migrate"]',
    '    environment:',
    ...backendEnvironment('      '),
    ...sqliteVolume('    '),
  );
  if (isPostgres) {
    content.push('    depends_on:', '      postgres:', '        condition: service_healthy');
  }

  content.push(
    '',
    '  backend:',
    ...backendBuild('    '),
    '    restart: unless-stopped',
    '    environment:',
    ...backendEnvironment('      '),
    '    ports:',
    '      - "5000:5000"',
    ...sqliteVolume('    '),
    '    depends_on:',
    '      migrate:',
    '        condition: service_completed_successfully',
  );
  if (isPostgres) {
    content.push('      postgres:', '        condition: service_healthy');
  }

  if (hasFrontend) {
    content.push(
      '',
      '  frontend:',
      '    build:',
      '      context: ..',
      '      dockerfile: apps/frontend/Dockerfile',
      '      args:',
      '        # Baked into the browser bundle at build time, so this must be',
      '        # an address the browser can reach, not the compose hostname.',
      '        VITE_API_BASE_URL: ${VITE_API_BASE_URL:-http://localhost:5000}',
      `    image: ${projectName}-frontend:latest`,
      '    restart: unless-stopped',
      '    ports:',
      '      - "3000:80"',
      '    depends_on:',
      '      - backend',
    );
  }

  content.push('', 'volumes:', isPostgres ? '  pgdata:' : '  app-data:');

  return lines(...content);
}

const BACKEND_DOCKERFILE = lines(
  '# syntax=docker/dockerfile:1',
  '# Build context is the repo root (see infra/compose.yaml).',
  'FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build',
  'WORKDIR /src',
  '',
  '# Copy project files first so the restore layer stays cached until a',
  '# project file actually changes.',
  'COPY apps/backend/Backend.sln apps/backend/',
  'COPY apps/backend/src/Domain/Domain.csproj apps/backend/src/Domain/',
  'COPY apps/backend/src/Application/Application.csproj apps/backend/src/Application/',
  'COPY apps/backend/src/Infrastructure/Infrastructure.csproj apps/backend/src/Infrastructure/',
  'COPY apps/backend/src/Infrastructure.Migrations.PostgreSQL/Infrastructure.Migrations.PostgreSQL.csproj apps/backend/src/Infrastructure.Migrations.PostgreSQL/',
  'COPY apps/backend/src/Infrastructure.Migrations.SQLite/Infrastructure.Migrations.SQLite.csproj apps/backend/src/Infrastructure.Migrations.SQLite/',
  'COPY apps/backend/src/API/API.csproj apps/backend/src/API/',
  'RUN dotnet restore apps/backend/src/API/API.csproj',
  '',
  'COPY apps/backend/ apps/backend/',
  'RUN dotnet publish apps/backend/src/API/API.csproj \\',
  '    --configuration Release \\',
  '    --no-restore \\',
  '    --output /app/publish \\',
  '    -p:UseAppHost=false',
  '',
  'FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final',
  'WORKDIR /app',
  '',
  '# /data holds the SQLite database file when that variant is used; the',
  '# named volume inherits this ownership on first use so the non-root',
  '# app user can write to it.',
  'RUN mkdir -p /data && chown app:app /data',
  '',
  'COPY --from=build /app/publish .',
  '',
  'USER app',
  'ENV ASPNETCORE_URLS=http://+:5000 \\',
  '    ASPNETCORE_ENVIRONMENT=Production',
  'EXPOSE 5000',
  '',
  '# Extra arguments select one-shot modes, for example:',
  '#   docker compose --env-file .env -f infra/compose.yaml run --rm backend --migrate',
  '#   docker compose --env-file .env -f infra/compose.yaml run --rm backend --seed',
  'ENTRYPOINT ["dotnet", "API.dll"]',
);

function buildFrontendDockerfile(isNpm: boolean): string {
  const content: string[] = [
    '# syntax=docker/dockerfile:1',
    '# Build context is the repo root (see infra/compose.yaml).',
    'FROM node:22-alpine AS build',
    'WORKDIR /app',
    '',
  ];

  if (isNpm) {
    content.push(
      '# Copy workspace manifests first so the install layer stays cached.',
      'COPY package.json ./',
      'COPY apps/frontend/package.json apps/frontend/',
      'COPY packages/api-client/package.json packages/api-client/',
      '# No lockfile is assumed on first scaffold, so this is npm install,',
      '# not npm ci. Commit package-lock.json and switch to npm ci for',
      '# reproducible image builds.',
      'RUN npm install --no-audit --no-fund',
      '',
      'COPY . .',
      '',
      'ARG VITE_API_BASE_URL=http://localhost:5000',
      'ENV VITE_API_BASE_URL=$VITE_API_BASE_URL',
      'RUN npm run build --workspace=@project/frontend',
    );
  } else {
    content.push(
      `RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate`,
      '',
      '# Copy workspace manifests first so the install layer stays cached.',
      'COPY package.json pnpm-workspace.yaml ./',
      'COPY apps/frontend/package.json apps/frontend/',
      'COPY packages/api-client/package.json packages/api-client/',
      '# No lockfile is assumed on first scaffold, hence --no-frozen-lockfile.',
      '# Commit pnpm-lock.yaml and switch to --frozen-lockfile (copying the',
      '# lockfile above) for reproducible image builds.',
      'RUN pnpm install --no-frozen-lockfile --filter @project/frontend...',
      '',
      'COPY . .',
      '',
      'ARG VITE_API_BASE_URL=http://localhost:5000',
      'ENV VITE_API_BASE_URL=$VITE_API_BASE_URL',
      'RUN pnpm --filter @project/frontend build',
    );
  }

  content.push(
    '',
    'FROM nginx:alpine AS final',
    'COPY apps/frontend/nginx.conf /etc/nginx/conf.d/default.conf',
    'COPY --from=build /app/apps/frontend/dist /usr/share/nginx/html',
    'EXPOSE 80',
  );

  return lines(...content);
}

const FRONTEND_NGINX_CONF = lines(
  'server {',
  '    listen 80;',
  '    server_name _;',
  '',
  '    root /usr/share/nginx/html;',
  '    index index.html;',
  '',
  '    gzip on;',
  '    gzip_types text/css application/javascript application/json image/svg+xml;',
  '',
  '    # Same-origin API access when the bundle was built with an empty',
  '    # VITE_API_BASE_URL. With the default compose build arg the browser',
  '    # calls http://localhost:5000 directly and this block is unused.',
  '    location /api/ {',
  '        proxy_pass http://backend:5000;',
  '        proxy_set_header Host $host;',
  '        proxy_set_header X-Real-IP $remote_addr;',
  '        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;',
  '        proxy_set_header X-Forwarded-Proto $scheme;',
  '    }',
  '',
  '    # Hashed build assets can be cached aggressively; index.html cannot.',
  '    location /assets/ {',
  '        expires 7d;',
  '        add_header Cache-Control "public, immutable";',
  '    }',
  '',
  '    location = /index.html {',
  '        add_header Cache-Control "no-cache";',
  '    }',
  '',
  '    # SPA fallback: unknown paths are client-side routes.',
  '    location / {',
  '        try_files $uri $uri/ /index.html;',
  '    }',
  '}',
);

function buildCi(isNpm: boolean, hasFrontend: boolean, pmRun: string): string {
  const content: string[] = [
    'name: CI',
    '',
    'on:',
    '  push:',
    '  pull_request:',
    '',
    'permissions:',
    '  contents: read',
    '',
    'concurrency:',
    '  group: ${{ github.workflow }}-${{ github.ref }}',
    '  cancel-in-progress: true',
    '',
    'jobs:',
    '  backend:',
    '    name: Backend (.NET)',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 15',
    '    env:',
    '      DOTNET_NOLOGO: "true"',
    '      DOTNET_CLI_TELEMETRY_OPTOUT: "true"',
    '    steps:',
    '      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1',
    '      - uses: actions/setup-dotnet@0f4a354dd5547a28c70b7853dbd95d5b67886e73 # v6.1.0',
    '        with:',
    '          dotnet-version: 10.0.x',
    `      - run: dotnet restore ${BACKEND_SOLUTION}`,
    `      - run: dotnet build ${BACKEND_SOLUTION} --configuration Release --no-restore`,
    `      - run: dotnet test ${BACKEND_SOLUTION} --configuration Release --no-build`,
  ];

  if (hasFrontend) {
    content.push(
      '',
      '  frontend:',
      '    name: Frontend',
      '    runs-on: ubuntu-latest',
      '    timeout-minutes: 15',
      '    steps:',
      '      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1',
    );
    if (!isNpm) {
      content.push(
        '      # Version comes from the packageManager field in package.json.',
        '      - uses: pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1',
      );
    }
    content.push(
      '      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0',
      '        with:',
      '          node-version: 22',
      `          cache: ${isNpm ? 'npm' : 'pnpm'}`,
      // The cache step above needs a committed lockfile; install stays
      // non-frozen so the first push still passes before one exists.
      isNpm ? '      - run: npm install --no-audit --no-fund' : '      - run: pnpm install --no-frozen-lockfile',
      `      - run: ${pmRun} lint`,
      `      - run: ${pmRun} format:check`,
      `      - run: ${pmRun} test:frontend`,
      `      - run: ${pmRun} build:frontend`,
    );
  }

  return lines(...content);
}

interface DocsArgs {
  projectName: string;
  database: 'postgresql' | 'sqlite';
  frontend: 'vue' | 'react' | 'none';
  hasFrontend: boolean;
  isPostgres: boolean;
  pmRun: string;
  installCommand: string;
}

function stackSummary(args: DocsArgs): string {
  const frontendLabel = args.frontend === 'vue' ? 'Vue 3 + Vite' : args.frontend === 'react' ? 'React + Vite' : null;
  const databaseLabel = args.isPostgres ? 'PostgreSQL' : 'SQLite';
  return frontendLabel
    ? `.NET 10 API (clean architecture), ${frontendLabel} frontend, EF Core with ${databaseLabel}`
    : `.NET 10 API (clean architecture), EF Core with ${databaseLabel}`;
}

function buildAgentsMd(args: DocsArgs): string {
  const { projectName, hasFrontend, isPostgres, pmRun, installCommand } = args;
  const content: string[] = [
    `# ${projectName} - Agent Guide`,
    '',
    `Stack: ${stackSummary(args)}.`,
    '',
    '## Commands',
    '',
    `- Install: \`${installCommand}\` and \`dotnet restore ${BACKEND_SOLUTION}\``,
    `- Dev (all): \`${pmRun} dev\`${hasFrontend ? ' - API on http://localhost:5000, frontend on http://localhost:3000' : ' - API on http://localhost:5000'}`,
    `- Dev (API only): \`${pmRun} dev:backend\``,
    ...(hasFrontend ? [`- Dev (frontend only): \`${pmRun} dev:frontend\``] : []),
    `- Build: \`${pmRun} build\``,
    `- Test: \`${pmRun} test\` (backend: \`${pmRun} test:backend\`${hasFrontend ? `, frontend: \`${pmRun} test:frontend\`` : ''})`,
    `- Lint / format check: \`${pmRun} lint\` and \`${pmRun} format:check\``,
    `- Migrate: \`${pmRun} db:migrate\` - Seed: \`${pmRun} db:seed\``,
    `- Full stack in Docker: \`${pmRun} docker:up\`, logs: \`${pmRun} docker:logs\`, stop: \`${pmRun} docker:down\``,
    ...(isPostgres ? [`- Local database only: \`${pmRun} infra:up\` / \`${pmRun} infra:down\``] : []),
    '',
    'Before finishing any change, run the relevant verification commands:',
    `\`${pmRun} test\`, \`${pmRun} lint\`, \`${pmRun} format:check\`, and \`${pmRun} build\`.`,
    'Do not claim a change works without running them.',
    '',
    '## Architecture boundaries',
    '',
    '- `apps/backend/src/Domain` - entities and domain rules. No dependencies',
    '  on other projects, EF Core, or ASP.NET.',
    '- `apps/backend/src/Application` - use cases, DTOs, and interfaces',
    '  (including the DbContext abstraction). Depends on Domain only.',
    '- `apps/backend/src/Infrastructure` - EF Core DbContext, migrations, and',
    '  external-service implementations. Depends on Application and Domain.',
    '- `apps/backend/src/API` - controllers, DI composition root, auth, and',
    '  HTTP concerns. Keep business logic out of controllers.',
    '- `apps/backend/tests/API.Tests` - backend tests. Add tests for new',
    '  endpoints and business rules here.',
  ];

  if (hasFrontend) {
    content.push(
      '- `apps/frontend` - Vite SPA on port 3000. Talks to the API through',
      '  `packages/api-client`; do not scatter raw fetch calls with hard-coded',
      '  base URLs through components.',
      '- `packages/api-client` - shared API client and DTO types used by the',
      '  frontend. Keep its types in sync with the API contracts.',
    );
  }

  content.push(
    '',
    '## API and auth conventions',
    '',
    '- Health check: `GET /api/health`.',
    '- Auth: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, and',
    '  `GET /api/v1/auth/me` (Bearer JWT). Products: `/api/v1/products`.',
    '  New endpoints require authorization unless there is an explicit',
    '  reason to allow anonymous access.',
    '- Passwords are only ever stored hashed. Never log passwords, tokens,',
    '  or connection strings.',
    '- JWT settings come from the environment: `JWT_KEY` (at least 32',
    '  characters), `JWT_ISSUER`, `JWT_AUDIENCE`. Browser origins allowed by',
    '  CORS come from `CORS_ALLOWED_ORIGINS` (comma-separated).',
    '',
    '## Database and migrations',
    '',
    `- Connection string comes from the \`CONNECTION_STRING\` environment`,
    `  variable (${isPostgres ? 'PostgreSQL via Npgsql' : 'SQLite file'}). Never hard-code credentials in code or appsettings.`,
    '- Apply migrations with `' + pmRun + ' db:migrate` (runs the API with',
    '  `--migrate`). Seed data with `' + pmRun + ' db:seed` (`--seed`); the',
    '  optional admin account comes from `SEED_ADMIN_EMAIL` /',
    '  `SEED_ADMIN_PASSWORD`.',
    '- Create a migration with `dotnet ef migrations add <Name>` using the',
    '  Infrastructure project and the API as startup project (see README).',
    '  Review the generated migration before committing it. Never edit a',
    '  migration that has already been applied anywhere, and never hand-edit',
    '  the model snapshot - regenerate instead.',
    '',
    '## Rules',
    '',
    '- Never commit `.env` or real secrets. `.env.example` holds placeholders',
    '  only; keep it updated when adding a new environment variable.',
    '- Keep the API on port 5000' + (hasFrontend ? ' and the frontend on port 3000' : '') + ' unless the change',
    '  explicitly requires otherwise - compose, CORS, and docs assume them.',
    '- Prefer small, focused changes. Match the existing code style',
    '  (.editorconfig for C#, Prettier for JS/TS/JSON/YAML/Markdown).',
  );

  return lines(...content);
}

function buildClaudeMd(projectName: string): string {
  return lines(
    `# ${projectName} - Claude Guide`,
    '',
    '@AGENTS.md',
    '',
    'The shared project guide above (AGENTS.md) is the source of truth for',
    'stack, commands, architecture boundaries, and conventions. Read it',
    'before making changes.',
    '',
    'Claude-specific notes:',
    '',
    '- Run the verification commands from AGENTS.md before reporting a',
    '  change as done, and show the actual output when something fails.',
    '- Ask before destructive database operations (dropping tables,',
    '  resetting migrations, `docker compose down -v`).',
    '- When adding an environment variable, update `.env.example`,',
    '  `infra/compose.yaml`, and the README configuration list together.',
  );
}

function buildReadme(args: DocsArgs): string {
  const { projectName, hasFrontend, isPostgres, pmRun, installCommand } = args;
  const frontendLabel = args.frontend === 'vue' ? 'Vue 3' : 'React';

  const content: string[] = [
    `# ${projectName}`,
    '',
    `Full-stack starter generated with [Template-P](https://github.com/ThienHN0910/Template-P): ${stackSummary(args)}.`,
    '',
    '## Prerequisites',
    '',
    '- [.NET 10 SDK](https://dotnet.microsoft.com/download)',
    '- [Node.js 22+](https://nodejs.org/)' + (args.installCommand.startsWith('pnpm') ? ' with pnpm (via Corepack: `corepack enable`)' : ''),
    '- [Docker](https://www.docker.com/) with Compose (optional, for the',
    '  containerized stack' + (isPostgres ? ' and the local PostgreSQL instance' : '') + ')',
    '',
    '## Quick start (Docker)',
    '',
    '```bash',
    'cp .env.example .env',
    '# Edit .env: set a real JWT_KEY (at least 32 characters)' +
      (isPostgres ? ' and DB_PASSWORD.' : '.'),
    `${pmRun} docker:up`,
    '```',
    '',
    'This builds and starts the whole stack. A one-shot `migrate` service',
    'applies the EF Core migrations first and then exits - seeing it in',
    '`Exited (0)` state is expected. The API starts only after migrations',
    'succeed.',
    '',
    '- API: http://localhost:5000 (health: http://localhost:5000/api/health)',
    ...(hasFrontend ? ['- Frontend: http://localhost:3000'] : []),
    ...(isPostgres ? ['- PostgreSQL: localhost:5432 (credentials from `.env`)'] : []),
    '',
    'Useful commands:',
    '',
    '```bash',
    `${pmRun} docker:logs   # follow logs`,
    `${pmRun} docker:down   # stop the stack (data volumes are kept)`,
    '# Optional: create the seed admin from SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD',
    `${COMPOSE_CMD} run --rm backend --seed`,
    '```',
    '',
    'Note: inside Docker the API connection string is built from the `DB_*`',
    'variables' +
      (isPostgres ? ' and points at the `postgres` service' : ' and the database file lives on the `app-data` volume') +
      ', so the host-oriented `CONNECTION_STRING` in `.env` only applies to',
    'local (non-Docker) runs. To delete all container data, run',
    `\`${COMPOSE_CMD} down -v\` - this is destructive.`,
    '',
    '## Local development',
    '',
    '```bash',
    installCommand,
    `dotnet restore ${BACKEND_SOLUTION}`,
    'cp .env.example .env',
    '# Edit .env: set JWT_KEY' + (isPostgres ? ' and keep DB_PASSWORD / CONNECTION_STRING in sync.' : '.'),
    '# The API reads real environment variables and does not load .env by',
    '# itself, so export them into your shell (bash/zsh):',
    'set -a; source .env; set +a',
    ...(isPostgres ? [`${pmRun} infra:up      # start PostgreSQL only`] : []),
    `${pmRun} db:migrate    # apply EF Core migrations`,
    `${pmRun} db:seed       # optional seed data / admin account`,
    `${pmRun} dev           # ${hasFrontend ? 'API + frontend together' : 'API'}`,
    '```',
    '',
    '- API: http://localhost:5000 (health: http://localhost:5000/api/health)',
    ...(hasFrontend
      ? [
          '- Frontend: http://localhost:3000 (the dev server proxies `/api` to',
          '  the API while `VITE_API_BASE_URL` is empty)',
        ]
      : []),
    ...(isPostgres
      ? [`- Stop the database with \`${pmRun} infra:down\`.`]
      : ['- The SQLite database file `app.db` is created in the repo root and', '  is git-ignored.']),
    '- On Windows, set the same variables in PowerShell',
    '  (`$env:JWT_KEY = "..."`) or your IDE run configuration instead of',
    '  sourcing `.env`. The `docker:*` and `infra:*` scripts pass',
    '  `--env-file .env` to Compose, so the Docker quick start needs no',
    '  export step.',
    '',
    '## API overview',
    '',
    '- `GET /api/health` - health check.',
    '- `POST /api/v1/auth/register` - create an account.',
    '- `POST /api/v1/auth/login` - exchange credentials for a JWT.',
    '- `GET /api/v1/auth/me` - current user; send `Authorization: Bearer <token>`.',
    '- `GET /api/health/ready` - readiness check including database access.',
    '- `/api/v1/products` - working CRUD example. In the Development',
    '  environment the OpenAPI document is at `/openapi/v1.json`.',
    '',
    '## Scripts',
    '',
    `- \`${pmRun} dev\` / \`dev:backend\`${hasFrontend ? ' / `dev:frontend`' : ''} - development servers.`,
    `- \`${pmRun} build\` - Release build${hasFrontend ? ' of backend and frontend' : ' of the backend'}.`,
    `- \`${pmRun} test\` - ${hasFrontend ? 'backend and frontend tests' : 'backend tests'}.`,
    `- \`${pmRun} lint\` and \`${pmRun} format:check\` - lint and formatting gates.`,
    `- \`${pmRun} format\` - apply Prettier formatting.`,
    `- \`${pmRun} db:migrate\` / \`db:seed\` - apply migrations / seed data.`,
    `- \`${pmRun} docker:up\` / \`docker:down\` / \`docker:logs\` - container stack.`,
    ...(isPostgres ? [`- \`${pmRun} infra:up\` / \`infra:down\` - local PostgreSQL only.`] : []),
    '',
    'CI (`.github/workflows/ci.yml`) runs backend restore/build/test' +
      (hasFrontend ? ' and frontend lint, format check, tests, and build' : '') +
      ' on every push and pull request. Commit the lockfile produced by',
    `\`${installCommand}\` so CI dependency caching works.`,
    '',
    '## Database migrations',
    '',
    'Apply existing migrations:',
    '',
    '```bash',
    `${pmRun} db:migrate`,
    '```',
    '',
    'Create a new migration after changing the EF Core model (the',
    '`CONNECTION_STRING` environment variable must point at a reachable',
    'database):',
    '',
    '```bash',
    'dotnet tool install --global dotnet-ef   # once; match the EF Core major version',
    'dotnet ef migrations add <MigrationName> \\',
    '  --project apps/backend/src/Infrastructure.Migrations.PostgreSQL/Infrastructure.Migrations.PostgreSQL.csproj \\',
    `  --startup-project ${API_PROJECT}`,
    '```',
    '',
    'Migrations live in per-provider assemblies',
    '(`Infrastructure.Migrations.PostgreSQL` / `.SQLite`) because EF model',
    'snapshots are provider-specific; add the migration to each provider',
    'you support, with `DATABASE_PROVIDER` matching the target assembly.',
    'Review the generated migration before committing it, and never edit a',
    'migration that has already been applied.',
    '',
    '## Project structure',
    '',
    '```text',
    'apps/',
    '  backend/',
    '    Backend.sln',
    '    Dockerfile',
    '    src/',
    '      Domain/          entities and domain rules (no dependencies)',
    '      Application/     use cases, DTOs, interfaces',
    '      Infrastructure/  EF Core DbContext, repositories, external services',
    '      Infrastructure.Migrations.PostgreSQL/  PostgreSQL EF migrations',
    '      Infrastructure.Migrations.SQLite/      SQLite EF migrations',
    '      API/             controllers, auth, composition root',
    '    tests/',
    '      API.Tests/       backend tests',
    ...(hasFrontend
      ? [
          `  frontend/            ${frontendLabel} + Vite SPA (port 3000)`,
          'packages/',
          '  api-client/          shared API client and DTO types',
        ]
      : []),
    'infra/',
    '  compose.yaml         full-stack docker compose',
    '.github/workflows/     CI',
    'AGENTS.md / CLAUDE.md  guidance for AI coding agents',
    '```',
    '',
    '## Configuration',
    '',
    'Configuration comes from environment variables; see `.env.example` for',
    'the full list with development placeholders. The important ones:',
    '',
    ...(isPostgres
      ? [
          '- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` -',
          '  PostgreSQL settings for compose and the container connection string.',
        ]
      : []),
    '- `DATABASE_PROVIDER` - `PostgreSQL` or `SQLite`.',
    '- `CONNECTION_STRING` - database connection string for local runs.',
    '- `JWT_KEY` - JWT signing key, at least 32 characters. Secret.',
    '- `JWT_ISSUER`, `JWT_AUDIENCE` - JWT issuer/audience claims.',
    '- `CORS_ALLOWED_ORIGINS` - comma-separated allowed browser origins.',
    '- `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` - optional seed admin.',
    ...(hasFrontend
      ? [
          '- `VITE_API_BASE_URL` - API base URL baked into the frontend bundle',
          '  at build time; empty means same-origin/proxy.',
        ]
      : []),
    '',
    '## Production notes',
    '',
    '- Replace every placeholder secret (`JWT_KEY`, database password, seed',
    '  admin password) and inject real secrets through your platform, never',
    '  through a committed `.env` file.',
    '- Terminate HTTPS at a reverse proxy or load balancer in front of the',
    '  API and frontend, and set `CORS_ALLOWED_ORIGINS` to your real',
    '  frontend origin(s).',
    ...(hasFrontend
      ? [
          '- `VITE_API_BASE_URL` is compiled into the frontend bundle, so',
          '  changing the API address means rebuilding the frontend image.',
        ]
      : []),
    ...(isPostgres
      ? ['- Back up the PostgreSQL volume/database and test restores.']
      : [
          '- SQLite on a single volume suits single-instance deployments;',
          '  move to PostgreSQL before scaling the API horizontally.',
        ]),
    '- The compose file targets local development and demos. Review',
    '  resource limits, logging, and update strategy before production use.',
  ];

  return lines(...content);
}
