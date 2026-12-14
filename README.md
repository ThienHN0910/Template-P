# Template-P

**Scaffold a full-stack monorepo base in one command — golden .NET 10 Clean Architecture presets with Vue 3 or React, plus experimental Node.js/FastAPI stacks.**

[![npm version](https://img.shields.io/npm/v/%40thienhn%2Fcreate-template?style=flat-square&logo=npm)](https://www.npmjs.com/package/@thienhn/create-template)
[![CI](https://img.shields.io/github/actions/workflow/status/ThienHN0910/Template-P/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/ThienHN0910/Template-P/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/node-%3E%3D22.13-brightgreen?style=flat-square&logo=node.js)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)
[![Case Study](https://img.shields.io/badge/Case_Study-Template--P-007ACC?style=flat-square)](https://thienhn.io.vn/projects/template-p-composable-cli-scaffolder-engine)

Template-P is the source repository for
[`@thienhn/create-template`](https://www.npmjs.com/package/@thienhn/create-template),
an interactive CLI that generates full-stack monorepos from bundled
blueprints, with optional AI-agent skills and MCP configuration. It is
developed and maintained by [ThienHN0910](https://github.com/ThienHN0910).

> This repository is the CLI engine itself, not a project template. Use the
> npm CLI below to generate a project; do not copy this repo through
> GitHub's **Use this template** button.

## Quick start

Requires **Node.js 22.13 or later** (Node.js 24 recommended).

```bash
npx @thienhn/create-template my-app --preset dotnet-clean-vue
cd my-app
cp .env.example .env   # set a real JWT_KEY (>= 32 chars) and DB_PASSWORD
pnpm install
pnpm docker:up         # full stack: migrate -> API :5000, frontend :3000
# ...or local dev against the compose database:
pnpm infra:up && pnpm db:migrate && pnpm dev
```

That is the whole golden path: one command scaffolds a complete base
(auth, EF Core database with migration + seed, frontend shell, tests,
lint/format gates, generated CI, Docker Compose, and an AI-context
bundle for coding agents), and the generated README/AGENTS.md carry
the exact commands from there. The golden presets are the
recommended path. Running without
`--preset` uses the legacy interactive (v2) flow, which is **deprecated**
and will be removed in the next major version.

## Features

- **Golden complete base** — .NET 10 Clean Architecture with Vue 3, React,
  or API-only: EF Core PostgreSQL (SQLite supported) with an initial
  migration and seed, JWT access + database-persisted refresh-token rotation
  with BCrypt password hashing, policy-based RBAC (`Admin` users/roles),
  full `Products` CRUD + search + pagination + file upload, capability ports
  (`IStorageService`, `IEmailSender`, `ICacheService`, `IBackgroundJobQueue`),
  ProblemDetails, correlation IDs, rate limiting, Vue/React Admin/Profile/i18n/theme
  shells, ESLint + cross-stack CI quality gates (`--max-file-lines`, `--max-fn-lines`),
  multi-CI (`--ci github|gitlab|both|none`), Docker Compose opt-in profiles
  (`storage`, `cache`, `email`, `otel`, `lb` Nginx load balancer), and a
  first-class AI-context bundle (below).
  Verified end to end in CI, including PostgreSQL and SQLite auth/CRUD flows.
- **Lifecycle CLI commands** — inspect presets and capabilities (`list`,
  `explain <capability>`), verify host runtimes and manifests (`doctor`),
  and safely add opt-in capabilities (`add storage/s3`, `cache/redis`,
  `email/smtp`, `observability/otel`, `ci/github`, `ci/gitlab`, `infra/lb`)
  to an existing Golden project.
- **Experimental presets** — Node.js (Fastify/Express) and Python FastAPI
  stacks, frozen and labeled as such; see the preset table.
- **Dry-run planning** — preview the exact file list a scaffold would
  write (same composer output, not an approximation) before any file
  is written.
- **Offline mode** — `--offline --no-ai` scaffolds entirely from bundled
  blueprints, with no upstream-generator or dynamic-skill downloads.
- **Pinned upstream tooling** — when the network is used, generators are
  invoked at exact pinned versions, never a floating `latest` tag, and any
  fallback to a bundled template is reported, not silent.
- **AI-native context** — golden presets ship a curated agent bundle
  (guide, per-tool pointers, six skills, pinned MCP), and
  `--ai-context` drops the same bundle into an existing project.
- **No telemetry** is added to generated projects.

## Two surfaces in CLI 3.1.0

CLI 3.1.0 ships two surfaces. They are not interchangeable, so check which
one a command uses before relying on an option:

**Default flow** (interactive, or non-interactive with `--yes`) — the v2
selection surface, **deprecated** and slated for removal in the next
major version:

- Backends: .NET 8 templates, Node.js (Fastify/Express), Python FastAPI.
- Frontends: Vue 3, React, Next.js, Nuxt 4. There is no API-only (`none`)
  frontend in this flow.
- Persistence: PostgreSQL (`postgres`), MySQL, SQLite, or none. SQL Server
  and MongoDB are not available in this flow.
- Architectures: `webapi-ddd`, `webapi-mvc`, `express-ddd`,
  `fastify-clean`, `modular`, or `blank`, depending on the backend.
- Package managers: pnpm, npm, and Bun.

**Preset and dry-run engine** (`--preset`, `--dry-run`) — the v3 capability
engine shipped in 3.0.0. Only the seven built-in presets below are available
through this surface, including the options those presets actually use
(for example .NET 10 generated backends, MongoDB in
`node-express-clean-next`, and API-only `none` in `dotnet-clean-api`).
Presets cannot be combined with `--backend`, `--arch`, `--frontend`, or
`--database` selection flags. `--dry-run` with selection flags plans the
equivalent v3 stack where a faithful mapping exists and errors clearly
where it does not; a bare `--dry-run` plans the `dotnet-clean-react`
preset.

For migration from v2, see the
[v2 to v3 migration guide](docs/guides/v2-to-v3-migration.md).

## Presets

| Preset | Tier | Backend | Frontend | Database |
| --- | --- | --- | --- | --- |
| `dotnet-clean-vue` | **Golden** | .NET 10, Clean Architecture | Vue 3 | PostgreSQL |
| `dotnet-clean-react` | **Golden** | .NET 10, Clean Architecture | React | PostgreSQL |
| `dotnet-clean-api` | **Golden** | .NET 10, Clean Architecture | None (API only) | PostgreSQL |
| `node-fastify-clean-vue` | Experimental | Node.js, Fastify, Clean Architecture | Vue 3 | PostgreSQL |
| `fastapi-modular-react` | Experimental | Python, FastAPI, Modular | React | PostgreSQL |
| `node-express-clean-next` | Experimental | Node.js, Express, Clean Architecture | Next.js | MongoDB |
| `fastapi-modular-nuxt` | Experimental | Python, FastAPI, Modular | Nuxt 4 | SQLite |

**Golden** presets are the maintainer's own stack and are verified end to
end in CI (scaffold, install, lint, format check, frontend tests, backend
build/tests, EF migration + seed on SQLite, register/login/me/protected
product flow). **Experimental**
presets ship frozen: they are not actively developed, are not all verified
end to end, and may be removed in the next major version.

```bash
# Generate from a preset
npx @thienhn/create-template my-app --preset dotnet-clean-vue

# Preview the exact files that would be written, without writing them
npx @thienhn/create-template my-app --dry-run --preset dotnet-clean-vue
```

## AI-native context

In the AI-agent era, the durable value of a template is not just code:
it is the context that makes an agent productive in the project from
the first prompt. Golden presets therefore ship a curated bundle, and
the same bundle can be dropped into a project you already have:

```bash
# Into an existing project (default: current directory)
npx @thienhn/create-template --ai-context .
npx @thienhn/create-template --ai-context ../my-project --dry-run  # preview
npx @thienhn/create-template --ai-context . --force               # overwrite
```

The bundle is deliberately small — six skills, not fifty-two:

- `AGENTS.md` — the shared guide: stack, exact commands, architecture
  boundaries, auth/database conventions, and a do-not list. Tailored
  to the detected stack (a Template-P golden project is recognized
  from its `template-p.config.json`).
- `CLAUDE.md`, `.cursor/rules/project.mdc`,
  `.github/muse-instructions.md` — thin per-tool pointers to it.
- `.agents/skills/` — six task playbooks: verify-before-done,
  add-api-endpoint, add-frontend-page, database-change, write-tests,
  review-diff.
- `.mcp.json` — MCP servers (filesystem, Chrome DevTools, and
  PostgreSQL when applicable) pinned to exact versions; the database
  connection string comes from the `DATABASE_URL` environment
  variable, never a committed credential.

Safety: `--ai-context` never overwrites existing files unless
`--force` is given, reports every skipped file, supports `--dry-run`,
and refuses symlinked targets/destinations. Golden presets include
the bundle by default; pass `--no-ai` to omit it.

## Usage

### Interactive

```bash
npx @thienhn/create-template
```

The flow asks for a project name, package manager, backend runtime,
architecture, database, frontend framework, and optional AI tooling.

### Non-interactive

```bash
npx @thienhn/create-template my-app \
  --backend dotnet \
  --arch webapi-ddd \
  --frontend react \
  --database postgres \
  --package-manager pnpm \
  --yes
```

### Dry run with selection flags

```bash
npx @thienhn/create-template my-app --dry-run \
  --backend node --arch fastify-clean --frontend vue3 --database postgres
```

### Offline, without AI tooling

```bash
npx @thienhn/create-template my-app --offline --no-ai --yes
```

Passing explicit selection flags (`--backend`, `--arch`, `--frontend`,
`--database`) also runs non-interactively, with defaults for anything not
specified. Alias flags must agree: `--database` with a different `--db`
value is an error, not a silent pick.

See the [command reference](docs/reference/commands.md) and the
[automation guide](docs/getting-started/automation.md) for every option
and default.

## Generated project structure

A preset-generated monorepo looks roughly like this (exact contents depend
on the chosen stack; API-only presets omit `apps/frontend`):

```text
my-app/
├── apps/
│   ├── backend/        # API server (ASP.NET Core, Fastify/Express, or FastAPI)
│   └── frontend/       # React, Vue, Next.js, or Nuxt app
├── .env.example        # Database and runtime settings to copy to .env
├── package.json        # Root scripts: dev, dev:backend, dev:frontend
└── pnpm-workspace.yaml # Workspace definition (pnpm presets)
```

The generated README in each project lists its install, environment,
database, and dev-server steps. Generated backends ship with working
`/api/health` and sample product endpoints so the frontend and API can be
verified end to end before you replace the sample code with your own.

## Requirements

- **Node.js 22.13 or later** to run the CLI (Node.js 24 recommended).
- The runtime for your chosen backend: the .NET SDK for .NET projects,
  Node.js for Node projects, or Python 3 for FastAPI projects. The CLI
  checks for missing runtimes and offers installation guidance.
- A package manager: pnpm, npm, or Bun.

## Trust and network boundaries

Use `--offline --no-ai` to scaffold from bundled blueprints while avoiding
upstream-generator and dynamic-skill downloads. Remote integrations and
dynamic skills are optional, and Template-P adds no telemetry to generated
projects.

When the network is used, upstream generators and skill tooling are invoked
through `npx` at exact pinned versions, never a floating `latest` tag:
`create-vue@3.20261210.1`, `create-next-app@16.5.1`, and `skills@1.10.1`.
The pins live in `packages/cli/src/upstream.ts`; to update one, verify the
new version with `npm view <package> version`, scaffold a project with it,
run the test suite, and bump the pin in the same change. If an upstream
generator fails, or is skipped in offline mode, the CLI prints a warning
naming the generator and the bundled template or skills used instead,
rather than falling back silently.

Auto-installing a missing runtime is opt-in at a prompt and runs only
allowlisted system package-manager commands (`winget install`,
`brew install`, `sudo apt update`/`install`) as an executable plus
argument array, without a shell. Declining, or a failed install, falls
back to manual download instructions.

## Documentation

- [Documentation index](docs/README.md)
- [Installation](docs/getting-started/installation.md)
- [Automation](docs/getting-started/automation.md)
- [Command reference](docs/reference/commands.md)
- [Compatibility contract](docs/reference/compatibility.md)
- [v2 to v3 migration guide](docs/guides/v2-to-v3-migration.md)
- [Changelog](CHANGELOG.md)

The shipped capability engine, multi-CI quality gates, and `list` / `explain` /
`doctor` / `add` lifecycle commands extend the
[design specification](docs/superpowers/specs/2026-09-16-template-p-v3-capability-architecture-design.md)
and [ADR-0004](docs/adr/0004-golden-ddd-ports-and-lifecycle.md).
Remaining roadmap items (`diff`, `upgrade`, and the community plugin SDK) remain planned work.

## Contributing

Bug fixes, documentation improvements, blueprint proposals, and focused
feature work are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md)
before opening a pull request, and follow the
[Code of Conduct](CODE_OF_CONDUCT.md).

- **Questions and ideas:** [GitHub Discussions](https://github.com/ThienHN0910/Template-P/discussions)
- **Bugs:** open an issue with the bug-report template
- **Security vulnerabilities:** follow [SECURITY.md](SECURITY.md); do not
  report them in public issues
- **Support:** see [SUPPORT.md](SUPPORT.md)

## Contributors

Template-P is maintained by
[@ThienHN0910](https://github.com/ThienHN0910). Contributions from the
community are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) to get
started.

[![Contributors](https://contrib.rocks/image?repo=ThienHN0910/Template-P)](https://github.com/ThienHN0910/Template-P/graphs/contributors)

## Case study and blog

- [Project case study](https://thienhn.io.vn/projects/template-p-composable-cli-scaffolder-engine)
- [Deep-dive engineering post](https://thienhn.io.vn/blog/building-template-p-scaffolding-monorepos-with-npx)
- [Author portfolio](https://thienhn.io.vn/)

## License

[MIT](LICENSE) © 2026 ThienHN0910.
