# Command reference

This is the interface implemented by `@thienhn/create-template` 3.0.0. The
default flow uses the v2 selection surface; `--preset` and `--dry-run` use
the separate v3 capability engine.

```text
npx @thienhn/create-template [project-name] [options]
```

`project-name` is optional. When it is omitted, the CLI uses `my-p-app` as the initial interactive default. Project names must satisfy npm package-name rules, and the destination directory must not already exist.

| Option | Values | Current v2 behavior |
| --- | --- | --- |
| `-b, --backend <type>` | `dotnet`, `node`, `fastapi` | Selects the backend family. |
| `-a, --arch <architecture>` | `webapi-ddd`, `webapi-mvc`, `express-ddd`, `fastify-clean`, `modular`, `blank` | Selects the backend architecture. Validity depends on the backend. |
| `-f, --frontend <type>` | `vue3`, `react`, `nextjs`, `nuxt3` | Selects the frontend family. |
| `-d, --database <type>` | `postgres`, `mysql`, `sqlite`, `none` | Selects the database. |
| `--db <type>` | `postgres`, `mysql`, `sqlite`, `none` | Alias for `--database`. |
| `-p, --package-manager <pm>` | `pnpm`, `npm`, `bun` | Selects the generated JavaScript workspace package manager. |
| `--pm <pm>` | `pnpm`, `npm`, `bun` | Shorthand for `--package-manager`. |
| `--preset <name>` | `dotnet-clean-vue`, `dotnet-clean-react`, `dotnet-clean-api` (golden); `node-fastify-clean-vue`, `fastapi-modular-react`, `node-express-clean-next`, `fastapi-modular-nuxt` (experimental/frozen) | Scaffolds a built-in v3 preset instead of the default flow. Cannot be combined with `--backend`, `--arch`, `--frontend`, or `--database`. The project name and target directory are validated exactly as in the default flow. |
| `--dry-run` | none | Prints the v3 execution plan without writing files, including the exact file list the scaffold would write (same composer output). With `--preset` it plans that preset; with selection flags it plans the equivalent v3 stack or errors clearly where no faithful mapping exists; bare `--dry-run` plans `dotnet-clean-react`. Also previews `--ai-context`. |
| `--offline` | none | Uses vendored blueprints and skips remote generator downloads. |
| `--ai-context [dir]` | existing directory (default: cwd) | Drops the curated AI-context bundle (`AGENTS.md`, `CLAUDE.md`, Cursor/Copilot pointers, six `.agents/skills/`, pinned `.mcp.json`) into an existing project without scaffolding an app. Stack is detected from `template-p.config.json`/`package.json`. Never overwrites existing files unless `--force`; skipped files are reported; symlinked targets/destinations are refused. Cannot be combined with a project name, `--preset`, or selection flags. |
| `--force` | none | With `--ai-context`: overwrite existing AI-context files. |
| `--no-ai` | none | Skips AI skill and MCP setup. With a golden preset, omits the AI-context bundle. |
| `-y, --yes` | none | Uses defaults and skips the interactive questionnaire. |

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
```
