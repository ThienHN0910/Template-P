# @thienhn/create-template

**Scaffold a full-stack monorepo base in one command — golden .NET 10 Clean Architecture presets with Vue 3 or React, plus experimental Node.js/FastAPI stacks.**

[![npm version](https://img.shields.io/npm/v/%40thienhn%2Fcreate-template?style=flat-square&logo=npm)](https://www.npmjs.com/package/@thienhn/create-template)
[![Node.js](https://img.shields.io/badge/node-%3E%3D22.13-brightgreen?style=flat-square&logo=node.js)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](https://github.com/ThienHN0910/Template-P/blob/main/LICENSE)

Interactive CLI that generates full-stack monorepos from bundled
blueprints, with optional AI-agent skills and MCP configuration. Source,
issues, and full documentation live in the
[Template-P repository](https://github.com/ThienHN0910/Template-P),
maintained by [@ThienHN0910](https://github.com/ThienHN0910).

## Quick start

Requires **Node.js 22.13 or later** (Node.js 24 recommended).

```bash
npx @thienhn/create-template my-app --preset dotnet-clean-vue
cd my-app
cp .env.example .env   # set a real JWT_KEY (>= 32 chars) and DB_PASSWORD
pnpm install
pnpm docker:up         # migrate -> API :5000, frontend :3000
```

Golden presets are the recommended path; the legacy interactive (v2)
flow is deprecated and will be removed in the next major version.

## Two surfaces in CLI 3.1.0

**Default flow** (interactive, or non-interactive with `--yes`) — the v2
selection surface, **deprecated**: .NET 8 templates, Node.js (Fastify/Express), and Python
FastAPI backends; Vue 3, React, Next.js, and Nuxt 4 frontends (no API-only
frontend); PostgreSQL, MySQL, SQLite, or no database (no SQL Server or
MongoDB); pnpm, npm, or Bun.

**Preset, quality-gate, and lifecycle engine** (`--preset`, `--dry-run`, `--ci`, `list`, `explain`, `doctor`, `add`) — the v3 capability engine shipped in 3.1.0, with the seven built-in presets below, customizable CI/line-limit gates (`--ci github|gitlab|both|none`, `--max-file-lines`, `--max-fn-lines`), Docker Compose opt-in profiles (`storage`, `cache`, `email`, `otel`, `lb`), and lifecycle management commands. Presets cannot be combined with `--backend`, `--arch`, `--frontend`, or `--database` selection flags.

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
npx @thienhn/create-template my-app --preset dotnet-clean-vue
# Exact file list a scaffold would write, without writing it:
npx @thienhn/create-template my-app --dry-run --preset dotnet-clean-vue
```

## AI-native context

Golden presets ship a curated AI-context bundle: tailored
`AGENTS.md`/`CLAUDE.md`, Cursor and Copilot pointers, six task skills
in `.agents/skills/`, and `.mcp.json` with MCP servers pinned to exact
versions (database URL from the `DATABASE_URL` environment variable).
The same bundle drops into an existing project without scaffolding:

```bash
npx @thienhn/create-template --ai-context .            # never overwrites
npx @thienhn/create-template --ai-context . --dry-run  # preview + skips
npx @thienhn/create-template --ai-context . --force    # overwrite
```

Existing files are reported as skipped unless `--force` is given.
Pass `--no-ai` with a golden preset to omit the bundle.

## Usage

```bash
# Interactive
npx @thienhn/create-template

# Non-interactive
npx @thienhn/create-template my-app \
  --backend dotnet \
  --arch webapi-ddd \
  --frontend react \
  --database postgres \
  --package-manager pnpm \
  --yes

# Offline, without AI tooling
npx @thienhn/create-template my-app --offline --no-ai --yes
```

The [command reference](https://github.com/ThienHN0910/Template-P/blob/main/docs/reference/commands.md)
documents every flag and preset option.

## Trust and network boundaries

`--offline --no-ai` scaffolds entirely from bundled blueprints, avoiding
upstream-generator and dynamic-skill downloads. When the network is used,
upstream generators are invoked at exact pinned versions, never a floating
`latest` tag, and any fallback to a bundled template is reported, not
silent. No telemetry is added to generated projects. Review generated
third-party output and configuration before production use.

## Documentation

- [Repository README](https://github.com/ThienHN0910/Template-P#readme)
- [Documentation index](https://github.com/ThienHN0910/Template-P/blob/main/docs/README.md)
- [Compatibility contract](https://github.com/ThienHN0910/Template-P/blob/main/docs/reference/compatibility.md)
- [Contributing](https://github.com/ThienHN0910/Template-P/blob/main/CONTRIBUTING.md)
- [Scaffold matrix workflow](https://github.com/ThienHN0910/Template-P/blob/main/.github/workflows/scaffold-matrix.yml) — CI evidence: golden presets verified end to end, plus legacy blank combinations
- [v3 capability architecture](https://github.com/ThienHN0910/Template-P/blob/main/docs/superpowers/specs/2026-09-16-template-p-v3-capability-architecture-design.md) — capability engine architecture (`list`, `explain`, `doctor`, and `add` shipped in 3.1.0; `diff`/`upgrade`/plugins planned)

## License

[MIT](https://github.com/ThienHN0910/Template-P/blob/main/LICENSE) © 2026 ThienHN0910.
