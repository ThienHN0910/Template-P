# Changelog

This project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and uses
semantic versioning for the published CLI.

## Unreleased

## [3.1.1] - 2026-12-14

### CI/CD & Patch Fixes

- Generated `.github/workflows/ci.yml` no longer enables `actions/setup-node` `cache: pnpm`/`npm` before a lockfile is committed, preventing first-push failures on freshly scaffolded repositories, and removes the duplicate `quality:check` step already enforced by the dedicated `quality-gate` job in GitHub Actions and GitLab CI.
- Isolated `postgres-compose-smoke` inside a cleaned temporary directory (`trap` cleanup) and added verification for `infra/compose.lb.yaml` alongside the five Compose profiles.
- Updated bug-report issue template version placeholder to `3.1.1`.

## [3.1.0] - 2026-12-14

### CLI Lifecycle & Architecture

- Added lifecycle subcommands:
  - `list` — displays all built-in presets and registered capabilities with honest `verified` / `experimental` support tiers.
  - `explain <capability>` — inspects capability metadata, dependencies, conflicts, contracts, and runtime requirements.
  - `doctor [dir]` — read-only environment diagnostics for `.NET 10`, `Node 22.13+`, `Python 3.13`, `Git`, `Docker`, and optional workspace `.template-p/manifest.json` verification.
  - `add <capability> [dir]` — safely enables and emits `storage/s3`, `cache/redis`, `email/smtp`, `observability/otel`, `ci/github`, `ci/gitlab`, and `infra/lb` into an existing Golden Base project (`--dry-run` preview, dirty Git working tree & modified-managed-file guards unless `--force`, manifest/config updates).
- Extracted `dispatchCli(argv, adapters)` and `CommandRunner` seams; collapsed EF Core provider layers into `dotnet-ef.ts`; made `ai-context.ts` the single owner of AI bundle generation; fixed `--version` / `--help` exit codes; enforced honest `supportTier` resolution in manifests and plans.
- Added `--ci <github|gitlab|both|none>`, `--max-file-lines <n>`, and `--max-fn-lines <n>` (defaults: `github`, `350`, `60`), persisting settings in `template-p.config.json`.
- Patched critical legacy v2 bugs: `__BE_PORT__` token substitution across frontend proxies, `.NET --db none` startup without EF SQLite errors, and sanitized pinned `mcp.json`.

### Golden Base (.NET 10 DDD, Vue 3 & React)

- Upgraded the Golden `.NET 10` Clean Architecture backend (`Backend.sln`, Domain, Application, Infrastructure, EF Migrations for PostgreSQL and SQLite, API, xUnit `WebApplicationFactory` integration tests):
  - Policy-based RBAC (`Role`, `Permission`, `/api/v1/admin/users`, `/api/v1/admin/roles`), database-persisted refresh-token rotation (`/api/v1/auth/refresh`) and revocation (`/api/v1/auth/logout`).
  - Full `Products` CRUD (`/api/v1/products` paginated/searchable `GET`, `GET/{id}`, `POST`, `PUT`, `DELETE`) and `/api/v1/storage/upload`.
  - Application capability ports (`IStorageService`, `IEmailSender`, `ICacheService`, `IBackgroundJobQueue`) with zero-infra default adapters paired with opt-in S3/R2/MinIO, Redis, SMTP, and OpenTelemetry adapters.
  - Global RFC ProblemDetails exception handling, correlation IDs, fixed-window rate limiting, `/api/health/ready`, Scalar interactive OpenAPI UI (`/scalar/v1` in Development), and `API.http` REST request collection.
- Upgraded Golden Vue 3 & React frontends + `@project/api-client`:
  - Automatic single-flight 401 token refresh retry, Products CRUD + search + pagination + image upload, Admin RBAC management page, Profile page, persistent Dark/Light theme, `en`/`vi` i18n switching, and toast notifications.
- Added cross-stack CI quality gates (`scripts/check-quality-gates.mjs` + GitHub Actions / GitLab CI jobs) and lightweight `infra/compose.yaml` opt-in profiles (`storage` MinIO, `cache` Redis, `email` Mailpit, `otel`, `lb` Nginx load balancer) with container healthchecks.

### CI fixes

- Generated `.mcp.json` is now emitted in the generated project's
  Prettier style, so the root `format:check` gate passes on a fresh
  golden scaffold.
- Legacy React/Vue templates ship `src/vite-env.d.ts` (TypeScript 7
  rejects CSS side-effect imports without it), and the Vue template
  pins TypeScript 6.x because vue-tsc does not support the TypeScript
  7 API yet.
- The experimental Nuxt template tracks Nuxt 4.x (Nuxt 3 is EOL with
  moderate advisories fixed only in 4.x) with the Nuxt 4 `app/`
  directory layout. The experimental Node preset pins Prisma 6.x:
  Prisma 7 rejects `url` in `schema.prisma` (P1012) and requires
  `prisma.config.ts` plus driver adapters, which is a deliberate
  migration still to do.

### AI-native context (Phase 3: C)

- New `--ai-context [dir]` command: drops a curated AI-context bundle
  into an existing project without scaffolding an app — tailored
  `AGENTS.md`/`CLAUDE.md`, Cursor rules, Copilot instructions, six
  task skills under `.agents/skills/`, and `.mcp.json` with MCP
  servers pinned to exact versions (database URL from the
  `DATABASE_URL` environment variable, never a committed credential).
  Stack is detected from `template-p.config.json`/`package.json`.
  Existing files are never overwritten unless `--force` is given;
  skipped files are reported; `--dry-run` previews; symlinked
  targets/destinations are refused.
- Golden presets now ship the same bundle by default (previously only
  basic `AGENTS.md`/`CLAUDE.md`); `--no-ai` omits it. The bundle
  replaces fetching dozens of third-party skills with six curated
  playbooks for the work the generated stack actually does.
- `--dry-run` file lists are now exact: the planner and the scaffolder
  share one composer pass (`collectScaffoldOperations`), so the plan
  lists precisely what a real scaffold would write instead of a
  hard-coded 4-5 file approximation.

### Golden complete base (Phase 2: B)

- Golden .NET presets (`dotnet-clean-vue`, `dotnet-clean-react`,
  `dotnet-clean-api`) now generate a complete base instead of a minimal
  slice: EF Core DbContext with repository/unit-of-work boundaries,
  shipped initial migrations for PostgreSQL and SQLite, `--migrate` /
  `--seed` / `--migrate-and-run` commands, optional seed admin from
  environment variables (no default admin password), and JWT
  register/login/me with BCrypt password hashing and protected product
  creation. CORS origins, database provider/connection string, and JWT
  settings are environment-driven; the API fails fast without a
  32+ character `JWT_KEY`.
- Golden Vue/React frontends ship router + route guards, login/register/
  dashboard pages with form validation, token storage, an authenticated
  API client, loading/error/empty states, strict TypeScript (6.x line for
  vue-tsc/typescript-eslint compatibility), ESLint, Prettier, and Vitest
  tests. Generated projects include backend xUnit integration tests
  (auth flow on SQLite), a GitHub Actions CI workflow, `.editorconfig`,
  app Dockerfiles, full-stack Docker Compose with a migrate init
  service, honest `.env.example`/README quickstart, basic
  `AGENTS.md`/`CLAUDE.md`, and `git init`.
- Scaffold-matrix CI now verifies the golden base end to end: install,
  frontend lint/format/tests/build, backend build/tests, EF migration +
  seed, and register/login/me/protected-product against SQLite.
  Experimental Node/FastAPI presets are unchanged and remain frozen.

### Golden-path narrowing (Phase 1: D-lite + A foundations)

- New golden preset `dotnet-clean-vue`; golden presets are
  `dotnet-clean-vue`, `dotnet-clean-react`, and `dotnet-clean-api`,
  verified end to end in CI (scaffold, install, build, run, health).
  Node/FastAPI/Next/Nuxt presets are labeled experimental/frozen in the
  CLI and docs; the interactive v2 flow is deprecated and will be
  removed in the next major version.
- Fixed the .NET preset startup crash (Swashbuckle vs Microsoft.OpenApi
  on net10): built-in OpenAPI, DbContext registration per provider,
  appsettings/launchSettings, CORS, `/api/health`, and working
  `--migrate`/`--seed` flags. Removed the fake `api:sync` script.
- Node preset backend build now runs `prisma generate` before `tsc`
  (previously failed as shipped); generated pnpm workspaces allow
  esbuild/Prisma build scripts. React/Vue preset frontends ship a
  tsconfig.
- Dependency versions are single-sourced in `packages/cli/src/versions.ts`
  with a drift-guard test against template manifests. Untested
  Dependabot majors in templates (Next 16, Nuxt 4, Vite 8, Express 5,
  Swashbuckle 11, EF 9 on net8) were reverted to verified versions.
  Dependabot now ignores semver-major updates everywhere.
- Deleted the dead `templates/v3/` tree (shipped in the npm tarball,
  read by no code). Archived historical plans under `docs/archive/`.
- Publish workflow refuses non-tag refs and tags that do not match the
  package version; prereleases publish to the `next` dist-tag.
- Silent fallbacks (missing backend template, unknown architecture,
  corrupt mergeJson input) now fail loudly; git-init failure warns.

### Security (Dependabot audit after PR #46)

- Template and generated-project dependencies raised to patched releases
  within their current majors: Next.js 15.5.29, React 19.3.1, Nuxt
  3.21.11, Vue 3.5.47, Vite 6.4.6, Fastify 5.12.9, Express 4.22.3,
  Prisma 7.10.1, MongoDB driver 6.22.0, EF Core 8.0.34 / 10.0.16, and
  current FastAPI/Pydantic floors. (Later automated major bumps in
  templates were reverted; see the golden-path entry above.)
- Workspace overrides pin transitive `vite` to ^7.3.8
  (CVE-2026-140097) and `source-map-js` to ^1.3.0.
- Dependabot now also watches the template manifests (npm, pip, NuGet),
  grouped weekly, so shipped template dependencies stay patched.

### Fixed (final hardening pass)

- Conflicting alias flags (`--database` vs `--db`, `--package-manager` vs
  `--pm`) now error instead of silently picking one; explicit selection
  flags run non-interactively with defaults for the rest instead of opening
  prompts that ignored them. `--preset --offline`/`--no-ai` now explain
  themselves, Ctrl+C exits 130, and a target path that is a file is
  reported as such.
- Generated `docker-compose.yml` pins the pgAdmin/Adminer images instead of
  `:latest`, drops the obsolete Compose `version` key, uses
  `restart: unless-stopped`, and aligns PostgreSQL on 17-alpine with the
  preset surface.
- JSON merge operations replace arrays wholesale instead of merging them
  index-wise, which could keep stale workspace entries.
- CI and publish workflows now set up the .NET 10 SDK explicitly (the test
  suite builds generated `net10.0` projects), CI verifies Node 22 and 24,
  and workflows carry timeouts and concurrency guards.
- Dependencies updated within their existing ranges: `@clack/prompts` 1.9,
  `commander` 15.1, `execa` 10.2, `vitest` 5.1, `@types/node` 26.6.12.

### Changed

- Repository and npm package READMEs were rewritten as standard
  open-source front pages: badges, feature list, preset table, usage
  examples, generated-project structure, requirements, and contributor
  sections. The npm README no longer overclaims v3 options (such as SQL
  Server or API-only mode) as generally available; both READMEs state the
  same v2/v3 surface split as the rest of the documentation.
  `CONTRIBUTING.md` gained full verification commands and preset/capability
  guidance, `SECURITY.md` a supported-versions table, and
  `CODE_OF_CONDUCT.md` an enforcement contact.

### Security

- Upstream generators and skill tooling are now invoked through `npx` at
  exact pinned versions (`create-vue@3.20261210.1`,
  `create-next-app@16.5.1`, `skills@1.10.1`, pinned in
  `packages/cli/src/upstream.ts`) instead of floating `@latest` tags. When an
  upstream generator fails or is skipped in offline mode, the CLI now warns
  and names the bundled fallback instead of falling back silently.
- Runtime auto-install no longer runs through a shell. Only allowlisted
  package-manager commands (`winget install`, `brew install`,
  `sudo apt update`/`install`) run, as an executable plus argument array,
  with the same prompt, timeout, and manual-download fallback.

### Fixed

- Preset output is now runnable end to end: Node presets gain a
  Fastify/Express server entry with package name and dev/build scripts,
  FastAPI presets gain `app/main.py` and `requirements.txt`, root scripts
  match the chosen backend and package manager (previously Node/FastAPI
  presets shipped `dotnet run` scripts), pnpm presets include
  `pnpm-workspace.yaml`, npm presets use npm-compatible workspace
  dependencies instead of the `workspace:` protocol, `.env.example` carries
  a `DATABASE_URL`/`MONGODB_URI` for non-.NET backends, and the generated
  README includes install and environment setup steps.
- CLI UX: `--version`/`-v` now works, invalid option values list the
  allowed choices, errors print a single clear message instead of a stack
  trace (set `CREATE_TEMPLATE_DEBUG=1` for the stack), and
  `--backend node|fastapi --yes` defaults to a compatible architecture
  instead of failing on the .NET default.
- The published npm tarball now includes the MIT `LICENSE` file, and the
  CLI bin entries are executable in git.

- Preset scaffolding (`--preset`) now applies the same project-name
  validation, target-directory resolution, and non-empty-target refusal as
  the default flow; the v3 engine additionally refuses non-empty targets and
  scaffold paths that escape the target directory.
- `--dry-run` now respects `--backend`, `--arch`, `--frontend`,
  `--database`/`--db`, and `--package-manager`/`--pm` selection flags instead
  of silently planning the default preset, and errors clearly for
  combinations with no faithful v3 mapping or for `--preset` combined with
  selection flags. A bare `--dry-run` still plans `dotnet-clean-react`.

- Documentation now states one consistent version story for CLI 3.0.0: the
  v3 preset/dry-run capability engine (six built-in presets) is shipped as a
  separate surface, while the default interactive/non-interactive flow
  remains the v2 selection surface (.NET 8 templates,
  PostgreSQL/MySQL/SQLite/none, Vue 3/React/Next.js/Nuxt 3, no API-only
  frontend). SQL Server, MongoDB, and API-only mode are not default-flow
  options; MongoDB and API-only appear only inside specific presets.

## 2.1.0 - 2026-09-16

### Added

- Added automated first-party language and encoding checks.
- Added an English documentation index, current v2 command reference, verification guide, and GitHub maintenance guide.

### Changed

- Standardized first-party repository, CLI, generated default-locale, and GitHub contribution text in professional English.
- Repositioned the repository as the source for the CLI-first `@thienhn/create-template` package and documented the approved v3 architecture separately from shipped v2 behavior.
- Disabled the engine repository's GitHub Template and Wiki features, enabled merged-branch cleanup, and added v3 delivery milestones.

### Fixed

- Removed mojibake from terminal messages, documentation, issue forms, and generated Vue localization while preserving valid optional Vietnamese translations.

## 2.0.1 - 2026-09-15

### Fixed

- Pinned the patched esbuild 0.28.2 across the development toolchain to address GHSA-g7r4-m6w7-qqqr.

### Changed

- Updated the release workflow to Node.js 24 and npm 11 for OIDC trusted publishing.

## 2.0.0 - 2026-09-14

### Changed

- **Breaking:** the published CLI now requires Node.js 22.13 or newer (previously 20.19).
- Updated CLI dependencies, including Clack 1.8, Commander 15, and execa 10, and refreshed the TypeScript 7 and Vitest 5 development toolchain.
- Added a verified CLI input and generated-workspace compatibility contract.
- Added OSS security, support, dependency-review, and release-provenance guidance.
- Added CI smoke tests that install and build generated Node/npm, .NET/pnpm, and FastAPI/npm projects from the packed CLI.

## 1.0.0 - 2026-09-13

### Added

- Initial public release of `@thienhn/create-template`.
