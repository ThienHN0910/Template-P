/**
 * Single source of truth for dependency versions emitted into generated
 * projects (composer layers, hybrid frontend layering, workspace manifests).
 *
 * Template manifests under `templates/` must declare the same versions;
 * `tests/version-drift.test.ts` fails when they disagree. Dependabot only
 * sees the template manifests, so a Dependabot bump must be mirrored here
 * in the same change (the drift test enforces it) and verified by
 * scaffolding before merge. Major bumps are a deliberate decision, not an
 * automated one: Dependabot is configured to ignore semver-major updates.
 *
 * Versions below are the combinations verified to install/build/run
 * together for the golden presets, not necessarily the newest majors.
 */
export const NPM_VERSIONS = {
  '@fastify/cors': '^10.1.0',
  // Prisma 7 rejects `url` in schema.prisma (P1012) and requires
  // prisma.config.ts + driver adapters; the experimental Node preset
  // pins the last 6.x line until that migration is done deliberately.
  '@prisma/client': '^6.19.3',
  '@types/cors': '^2.8.19',
  '@types/express': '^5.0.6',
  '@types/node': '^22.20.8',
  '@types/react': '^19.3.3',
  '@types/react-dom': '^19.3.0',
  '@vitejs/plugin-react': '^4.7.0',
  '@testing-library/react': '^16.3.3',
  '@vitejs/plugin-vue': '^5.2.4',
  '@vue/test-utils': '^2.6.0',
  concurrently: '^9.2.5',
  cors: '^2.8.6',
  dotenv: '^18.0.10',
  eslint: '^10.17.0',
  'eslint-plugin-react-hooks': '^7.1.1',
  'eslint-plugin-vue': '^10.13.0',
  express: '^4.22.3',
  fastify: '^5.12.9',
  mongodb: '^6.22.0',
  next: '^15.5.29',
  'next-themes': '^0.4.6',
  // Nuxt 3 is EOL and carries moderate advisories fixed only in 4.x;
  // the experimental Nuxt template tracks the 4.x line.
  nuxt: '^4.7.1',
  // Exact: 31.3.0 is too fresh for pnpm minimumReleaseAge and makes
  // first install mutate pnpm-workspace.yaml.
  jsdom: '31.2.0',
  pinia: '^4.1.0',
  prettier: '^3.10.2',
  prisma: '^6.19.3',
  react: '^19.3.1',
  'react-router-dom': '^7.18.7',
  'react-dom': '^19.3.1',
  sass: '^1.109.0',
  tailwindcss: '^4.3.5',
  // Exact: 4.23.16 is too fresh for pnpm minimumReleaseAge and makes
  // first install mutate pnpm-workspace.yaml.
  tsx: '4.23.15',
  typescript: '^7.0.2',
  // Golden frontend tooling (vue-tsc, typescript-eslint) does not support
  // the TypeScript 7 API yet; generated frontends pin the 6.x line.
  'typescript-6': '^6.0.3',
  'typescript-eslint': '^8.75.0',
  vitest: '^5.1.2',
  'vue-eslint-parser': '^10.5.1',
  'vue-router': '^5.7.1',
  vite: '^6.4.6',
  vue: '^3.5.47',
  'vue-i18n': '^11.5.0',
  'vue-tsc': '^3.4.1',
} as const;

/** NuGet versions for generated .NET 10 (preset / golden) projects. */
export const NUGET_VERSIONS = {
  'BCrypt.Net-Next': '4.2.1',
  'Microsoft.AspNetCore.Authentication.JwtBearer': '10.0.16',
  'Microsoft.Bcl.Cryptography': '10.0.16',
  'Microsoft.AspNetCore.Mvc.Testing': '10.0.16',
  'Microsoft.AspNetCore.OpenApi': '10.0.16',
  'Microsoft.EntityFrameworkCore': '10.0.16',
  'Microsoft.EntityFrameworkCore.Design': '10.0.16',
  'Microsoft.EntityFrameworkCore.Sqlite': '10.0.16',
  'Microsoft.EntityFrameworkCore.SqlServer': '10.0.16',
  'Microsoft.Extensions.Caching.StackExchangeRedis': '10.0.16',
  'MongoDB.Driver': '3.2.1',
  'MySql.EntityFrameworkCore': '10.0.12',
  'Npgsql.EntityFrameworkCore.PostgreSQL': '10.0.4',
  'OpenTelemetry.Exporter.OpenTelemetryProtocol': '1.21.0',
  'OpenTelemetry.Extensions.Hosting': '1.21.0',
  'OpenTelemetry.Instrumentation.AspNetCore': '1.21.0',
  'Scalar.AspNetCore': '3.5.0',
  'SQLitePCLRaw.bundle_e_sqlite3': '3.0.5',
  'xunit.v3': '4.0.4',
} as const;

/**
 * NuGet versions for the legacy v2 .NET 8 templates (deprecated surface,
 * frozen). EF Core 8.0.x is the last line targeting net8.0; Swashbuckle
 * 6.9.0 is the last line compatible with it. Do not raise these to the
 * .NET 10 line above.
 */
export const NUGET_NET8_VERSIONS = {
  'Microsoft.EntityFrameworkCore': '8.0.34',
  'Microsoft.EntityFrameworkCore.Design': '8.0.34',
  'Microsoft.EntityFrameworkCore.Sqlite': '8.0.34',
  'Npgsql.EntityFrameworkCore.PostgreSQL': '8.0.11',
  'Pomelo.EntityFrameworkCore.MySql': '8.0.3',
  'Swashbuckle.AspNetCore': '6.9.0',
} as const;

/** Python requirement floors (`name>=floor`) for generated FastAPI projects. */
export const PYTHON_VERSIONS = {
  aioodbc: '0.5',
  aiosqlite: '0.22.1',
  asyncmy: '0.2',
  fastapi: '0.168.0',
  psycopg: '3.3.10',
  'psycopg2-binary': '2.9.13',
  pydantic: '2.14.4',
  'pydantic-settings': '2.16.4',
  pymongo: '4.9',
  pymysql: '1.2.4',
  'python-dotenv': '1.2.4',
  sqlalchemy: '2.1.10',
  sqlmodel: '0.0.50',
  uvicorn: '0.56.0',
} as const;

/**
 * MCP servers emitted into generated `.mcp.json`, pinned to exact
 * versions verified on the npm registry (2026-12-13). `npx -y <pkg>`
 * without a version would fetch whatever is newest at run time; the
 * AI-context bundle always emits `pkg@version`.
 */
export const MCP_SERVER_VERSIONS = {
  '@modelcontextprotocol/server-filesystem': '2.4.3',
  '@modelcontextprotocol/server-postgres': '0.6.2',
  'chrome-devtools-mcp': '1.16.0',
} as const;

/** Container images for generated docker compose files. */
export const DOCKER_IMAGES = {
  postgres: 'postgres:17-alpine',
  mysql: 'mysql:8.4',
  sqlserver: 'mcr.microsoft.com/mssql/server:2022-latest',
  mongodb: 'mongo:7',
  minio: 'minio/minio:RELEASE.2025-02-18T16-25-55Z',
  redis: 'redis:7.4-alpine',
  mailpit: 'axllent/mailpit:v1.22',
  otelCollector: 'otel/opentelemetry-collector-contrib:0.120.0',
  nginx: 'nginx:1.27-alpine',
} as const;
