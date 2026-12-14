# Command reference

This is the interface implemented by `@thienhn/create-template` 3.1.0. Golden
presets (`--preset`), multi-CI/quality gates, and lifecycle subcommands (`list`,
`explain`, `doctor`, `add`) run on the v3 capability engine; scaffolding without
`--preset` uses the deprecated v2 selection surface.

```text
npx @thienhn/create-template [project-name] [options]
npx @thienhn/create-template <command> [options]
```

`project-name` is optional. When it is omitted, the CLI uses `my-p-app` as the initial interactive default. Project names must satisfy npm package-name rules, and the destination directory must not already exist.

### v3 Preset, Quality Gate, and Standalone Options

| Option | Values | Behavior |
| --- | --- | --- |
| `--preset <name>` | `dotnet-clean-vue`, `dotnet-clean-react`, `dotnet-clean-api` (golden); `node-fastify-clean-vue`, `fastapi-modular-react`, `node-express-clean-next`, `fastapi-modular-nuxt` (experimental/frozen) | Scaffolds a built-in v3 preset instead of the default flow. Cannot be combined with `--backend`, `--arch`, `--frontend`, or `--database`. The project name and target directory are validated exactly as in the default flow. |
| `--ci <provider>` | `github`, `gitlab`, `both`, `none` | Golden presets and `--dry-run` plans only: selects CI pipeline generation (`.github/workflows/ci.yml` and/or `.gitlab-ci.yml`, default: `github`). |
| `--max-file-lines <n>` | integer >= `50` | Golden presets and `--dry-run` plans only: sets maximum non-blank/comment lines per source file enforced by generated ESLint and CI quality gates (default: `350`). |
| `--max-fn-lines <n>` | integer >= `10` | Golden presets and `--dry-run` plans only: sets maximum lines per function/method enforced by generated ESLint and CI quality gates (default: `60`). |
| `--dry-run` | none | Prints the v3 execution plan without writing files, including the exact file list the scaffold would write (same composer output). With `--preset` it plans that preset; with selection flags it plans the equivalent v3 stack or errors clearly where no faithful mapping exists; bare `--dry-run` plans `dotnet-clean-react`. Also previews `--ai-context` and `add`. |
| `--ai-context [dir]` | existing directory (default: cwd) | Drops the curated AI-context bundle (`AGENTS.md`, `CLAUDE.md`, Cursor/Copilot pointers, six `.agents/skills/`, pinned `.mcp.json`) into an existing project without scaffolding an app. Stack is detected from `template-p.config.json`/`package.json`. Never overwrites existing files unless `--force`; skipped files are reported; symlinked targets/destinations are refused. Cannot be combined with a project name, `--preset`, or selection flags. |
| `--force` | none | With `--ai-context` or `add`: allow overwriting existing/modified managed files (and bypass dirty Git check for `add`). |

### Legacy v2 Selection & Shared Options

| Option | Values | Current v2 behavior |
| --- | --- | --- |
| `-b, --backend <type>` | `dotnet`, `node`, `fastapi` | Selects the backend family. |
| `-a, --arch <architecture>` | `webapi-ddd`, `webapi-mvc`, `express-ddd`, `fastify-clean`, `modular`, `blank` | Selects the backend architecture. Validity depends on the backend. |
| `-f, --frontend <type>` | `vue3`, `react`, `nextjs`, `nuxt3` | Selects the frontend family. |
| `-d, --database <type>` | `postgres`, `mysql`, `sqlite`, `none` | Selects the database. |
| `--db <type>` | `postgres`, `mysql`, `sqlite`, `none` | Alias for `--database`. |
| `-p, --package-manager <pm>` | `pnpm`, `npm`, `bun` | Selects the generated JavaScript workspace package manager (also honored by `--preset` and `--dry-run`). |
| `--pm <pm>` | `pnpm`, `npm`, `bun` | Shorthand for `--package-manager`. |
| `--offline` | none | Uses vendored blueprints and skips remote generator downloads. |
| `--no-ai` | none | Skips AI skill and MCP setup. With a golden preset or `--dry-run`, omits the AI-context bundle. |
| `-y, --yes` | none | Uses defaults and skips the interactive questionnaire. |

## Lifecycle subcommands (v3.1)

| Command | Purpose |
| --- | --- |
| `create-template list` | Lists all built-in presets and registered capabilities with honest `verified` / `experimental` support tiers. |
| `create-template explain <capability>` | Displays capability metadata, contracts (`provides`, `requires`, `conflicts`), dependencies, and runtime requirements. |
| `create-template doctor [dir]` | Inspects host runtimes (`.NET 10`, `Node 22.13+`, `Python 3.13`, `Git`, `Docker`) and optional project `.template-p/manifest.json` in read-only mode. |
| `create-template add <capability> [dir]` | Adds `storage/s3`, `cache/redis`, `email/smtp`, `observability/otel`, `ci/github`, `ci/gitlab`, or `infra/lb` into an existing Golden Base workspace. Supports `--dry-run` and refuses dirty Git trees or modified managed files unless `--force` is passed. |

## Defaults with `--yes`

Unspecified values currently default to pnpm, .NET 8 with `webapi-ddd`, PostgreSQL, and Vue. The default frontend feature selection includes TypeScript, router support, Pinia state management, ESLint, Prettier, Vitest, dark mode, SCSS, and i18n.

## Examples

```bash
npx @thienhn/create-template my-app --backend node --arch blank --frontend react --database none --package-manager npm --yes
```

```bash
npx @thienhn/create-template my-app --offline --no-ai --yes
```

Selectable options are not equivalent to production verification. Review the [default-flow (v2) compatibility contract](compatibility.md).

```bash
# AI context into an existing project (preview first)
npx @thienhn/create-template --ai-context . --dry-run
npx @thienhn/create-template --ai-context .

# Custom CI and clean-code gates on a Golden preset
npx @thienhn/create-template my-app --preset dotnet-clean-vue --ci both --max-file-lines 300 --max-fn-lines 50

# Lifecycle inspection and capability add-ons
npx @thienhn/create-template list
npx @thienhn/create-template explain storage/s3
npx @thienhn/create-template doctor
npx @thienhn/create-template add cache/redis --dry-run
npx @thienhn/create-template add cache/redis
```
