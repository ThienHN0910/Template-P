# V3.1 Golden DDD Base, Architecture Deepening, and Lifecycle Commands

**Status:** ready-for-agent

## Problem Statement

Template-P 3.0.0 ships a promising Golden Base and capability engine, but suffers from architectural friction (overwriting composer seams, duplicated AI-context and EF Core builders, an untestable CLI entrypoint, and unaligned runtime checks), dishonest `supportTier` metadata on experimental presets, incomplete real-world application workflows (missing CRUD update/delete, pagination, refresh tokens, RBAC, and decoupled third-party adapters like object storage, email, caching, background jobs, observability, and load balancing), unimplemented CLI lifecycle commands (`list`, `explain`, `doctor`, `add`), and several high-severity bugs in the deprecated v2 flow.

## Solution

Deepen the CLI Engine around clean seams, patch the critical v2 bugs while keeping experimental presets honestly labeled, upgrade the Golden Base into a production-ready DDD Ports-and-Adapters application (RBAC + refresh-token rotation, full CRUD + pagination + file upload, zero-infra default adapters paired with S3/R2, Redis, SMTP/Resend, OpenTelemetry, and Nginx load-balancer Compose profiles, plus customizable CI quality gates for GitHub/GitLab), and ship `list`, `explain`, `doctor`, and `add` lifecycle commands before releasing `@thienhn/create-template@3.1.0`.

## User Stories

1. As a CLI maintainer, I want golden and experimental composition to dispatch at one clean seam without base modules emitting files that get silently overwritten, so changes have strong locality.
2. As a CLI maintainer, I want all four EF Core database provider layers collapsed into one parameterized module, so DbContext changes happen in a single place.
3. As a CLI maintainer, I want `ai-context` to own every generated AI guide, rule, skill, and MCP config without duplicate `AGENTS.md`/`CLAUDE.md` builders in workspace layers.
4. As a CLI maintainer, I want CLI argument routing and option mapping extracted from `process.exit` behind an injectable adapter seam, so all CLI commands and flags are unit-testable in-process and `--dry-run` matches live defaults.
5. As a CLI user running an experimental preset, I want `.template-p/manifest.json` to report `supportTier: "experimental"` honestly instead of `"verified"`.
6. As a legacy v2 user, I want generated React/Nuxt proxies to receive the real backend port instead of `__BE_PORT__`, `.NET --db none` to start without crashing on an empty SQLite connection string, and `mcp.json` to have valid pinned packages without hardcoded credentials.
7. As a Golden Base developer, I want a clean `Backend.sln` without duplicate platform lines or missing SQLite migration project configurations.
8. As a Golden Base developer, I want JWT access tokens paired with database-persisted refresh-token rotation, logout revocation, and policy-based RBAC (`Roles` and `Permissions`), so real-world authorization works out of the box.
9. As a Golden Base developer, I want complete `Products` CRUD (`GET` paginated/searchable list, `GET` by ID, `POST`, `PUT`, `DELETE`) and `201 Created` on registration, plus a production API baseline (ProblemDetails, Correlation IDs, Rate Limiting, Structured Logging, `/api/health` and `/api/health/ready`).
10. As a Golden Base architect, I want third-party concerns isolated behind Application Capability Ports (`IStorageService`, `IEmailSender`, `ICacheService`, `IBackgroundJobQueue`) with zero-infra local default adapters and ready-to-enable adapters for S3/R2, Redis, SMTP/Resend, and OpenTelemetry.
11. As a Golden Base frontend developer (Vue 3 & React), I want automatic refresh-token retry on 401 responses, full Products CRUD with search, pagination, and image upload, an Admin RBAC management page, a Profile page, Dark mode, `en`/`vi` i18n, and toast/error handling.
12. As a DevOps engineer, I want `infra/compose.yaml` to run lightly by default and offer opt-in Compose profiles for MinIO (S3-compatible), Redis, Mailpit, OpenTelemetry Collector, and an Nginx multi-replica load balancer.
13. As a team lead scaffolding a project, I want to choose the CI provider (`--ci github|gitlab|both|none`) and customize clean-code limits (`--max-file-lines`, `--max-fn-lines`) right from the CLI, emitting automated quality-gate checks in GitHub Actions and/or GitLab CI.
14. As a CLI user, I want `create-template list`, `create-template explain <capability>`, `create-template doctor` (checking `.NET 10`, `Node 22+`, `Python 3.13`, `Git`, `Docker`), and `create-template add <capability>` to inspect environments and safely add capabilities (`storage/s3`, `cache/redis`, `email/smtp`, `observability/otel`, `ci/github`, `ci/gitlab`, `infra/lb`) to an existing Golden Base project using its manifest.
15. As a QA engineer, I want CI to verify PostgreSQL/Compose smoke runs and CLI entrypoint execution alongside the existing SQLite matrix before releasing `3.1.0`.

## Implementation Decisions

- **CLI Dispatcher & Installer Seams**: Extract `dispatchCli(argv, adapters)` from the CLI entrypoint; isolate OS command execution behind a `CommandRunner` adapter; align runtime checks in `doctor` and preflight checks with `.NET 10`, `Node 22.13+`, `Python 3.13`, `Git`, and `Docker`.
- **Single Composition & AI Seams**: Route `collectScaffoldOperations` cleanly between golden and experimental paths; parameterize one `dotnet-ef` module over provider metadata; unify target-directory validation; make `ai-context` the single producer of `AGENTS.md`, `CLAUDE.md`, Cursor/Copilot instructions, `.mcp.json`, and skills.
- **Honest Support Tiers**: Derive `supportTier` from resolved capability and preset support tier so golden presets emit `verified` and frozen experimental presets emit `experimental`.
- **Legacy v2 Targeted Fixes**: Apply token replacement to frontend targets as well as backend targets; omit EF/SQLite startup wiring when v2 `.NET` uses `none`; sanitize v2 `mcp.json` to match pinned MCP server names and `${DATABASE_URL}`.
- **Golden Backend DDD & Ports/Adapters**:
  - Domain & Application define `User`, `Role`, `Permission`, `RefreshToken`, `Product`, and Capability Ports (`IStorageService`, `IEmailSender`, `ICacheService`, `IBackgroundJobQueue`).
  - Infrastructure implements EF Core (PostgreSQL/SQLite) + `LocalDiskStorageService` / `S3StorageService` (AWS S3, Cloudflare R2, MinIO via `AWSSDK.S3` or SigV4), `ConsoleEmailSender` / `SmtpEmailSender`, `MemoryCacheService` / `RedisCacheService`, `ChannelBackgroundJobQueue`, and optional OpenTelemetry instrumentation, selectable via configuration/env.
  - API adds Correlation ID middleware, Global RFC ProblemDetails, Rate Limiting, JWT + Refresh Token rotation (`/auth/refresh`, `/auth/logout`), Policy-based RBAC (`/admin/users`, `/admin/roles`), `/products` pagination/search/update/delete, `/storage/upload` + file serving, and `/api/health` + `/api/health/ready`.
- **Golden Frontend (Vue 3 & React)**: Shared `@project/api-client` handles typed endpoints, auth header injection, and automatic single-flight refresh retry; UI provides Login, Register, Dashboard/Products CRUD + pagination + search + image upload, Admin Users/Roles page, Profile page, Dark/Light theme, `en`/`vi` i18n, and toast notifications.
- **Customizable Quality Gates & Multi-CI**: Accept `--ci <github|gitlab|both|none>` (default `github`), `--max-file-lines <n>` (default `350`), and `--max-fn-lines <n>` (default `60`); store settings in `template-p.config.json`; enforce line limits in generated ESLint and cross-stack quality-gate CI jobs for GitHub Actions and/or GitLab CI.
- **Nginx Load Balancer & Compose Profiles**: Include Nginx reverse-proxy/load-balancer config and optional `compose.yaml` profiles (`storage`, `cache`, `email`, `otel`, `lb`) so default startup remains lightweight while every 3rd-party stack is one flag away.
- **Lifecycle Commands**: Implement `list`, `explain <capability>`, `doctor`, and `add <capability>` (`--dry-run` preview, refuses dirty git or modified-managed overwrite unless `--force`, updates `.template-p/manifest.json` and `template-p.config.json`).

## Testing Decisions

- Test exclusively through public interfaces/seams:
  - **CLI Dispatch Seam**: Invoke `dispatchCli` in-process with fake prompt/fs/runner adapters covering `create`, `list`, `explain`, `doctor`, `add`, `--ai-context`, `--ci`, `--max-file-lines`, `--max-fn-lines`, `--dry-run`, and validation failures.
  - **Composition & Manifest Seam**: Assert single-pass idempotency, honest `supportTier` (`verified` vs `experimental`), and non-destructive `add` operations.
  - **Generated Golden Backend Seam**: Run `dotnet test` (xUnit + `WebApplicationFactory`) testing register (`201`), login, refresh rotation, logout revocation, RBAC `403`/`200`, Products pagination/CRUD, and LocalDisk/MemoryCache/ChannelQueue behavior.
  - **Generated Golden Frontend Seam**: Run Vitest tests covering auth refresh flow, Products CRUD/upload UI, RBAC guard, and `en`/`vi` i18n.
  - **v2 & CI Verification**: Unit tests for `__BE_PORT__`, `.NET --db none`, and sanitized `mcp.json`; CI workflow testing PostgreSQL/Compose smoke and quality gates.

## Out of Scope

- Wiring real Prisma/SQLAlchemy/MongoDB runtime logic into the 4 frozen experimental Node/Python presets.
- Removing the deprecated v2 interactive flow (slated for v4.0.0).
- Implementing `diff`, `upgrade`, and the community plugin SDK (slated for v3.2/v3.3).
- Full browser Playwright runner in unit tests (covered at API + Vitest + CI smoke seams).

## Further Notes

- Release target after verification: `@thienhn/create-template@3.1.0` with updated `CHANGELOG.md`, `README.md`, `docs/reference/commands.md`, and `docs/reference/compatibility.md`.
