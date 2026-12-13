# Template-P

[![Case Study](https://img.shields.io/badge/Case_Study-Template--P-007ACC?style=flat-square&logo=vercel)](https://thienhn.io.vn/projects/template-p-composable-cli-scaffolder-engine)
[![Blog](https://img.shields.io/badge/Blog-Building_Template--P-orange?style=flat-square)](https://thienhn.io.vn/blog/building-template-p-scaffolding-monorepos-with-npx)
[![Author](https://img.shields.io/badge/Author-ThienHN-4FC08D?style=flat-square)](https://thienhn.io.vn/)

Template-P is the source repository for `@thienhn/create-template`, an interactive CLI and capability engine that scaffolds full-stack monorepos from verified blueprints and modular adapters. Developed and maintained by [ThienHN](https://thienhn.io.vn/).

## Quick start

Template-P requires Node.js 22.13 or later (Node.js 24 recommended).

```bash
npx @thienhn/create-template my-app
```

Run the command without a project name to choose the name interactively. The npm CLI is the primary installation path; this engine repository is not a project to copy through GitHub's **Use this template** button.

## What CLI 3.0.0 offers

CLI 3.0.0 ships two surfaces. They are not interchangeable, so check which
one a command uses before relying on an option:

**Default flow (interactive, or non-interactive with `--yes`)** — the v2
selection surface:

- Backends: .NET 8 templates, Node.js (Fastify/Express), and Python FastAPI.
- Frontends: Vue 3, React, Next.js, and Nuxt 3. There is no API-only
  (`none`) frontend in this flow.
- Persistence: PostgreSQL (`postgres`), MySQL, SQLite, or none. SQL Server
  and MongoDB are not available in this flow.
- Architectures: `webapi-ddd`, `webapi-mvc`, `express-ddd`,
  `fastify-clean`, `modular`, or `blank`, depending on the backend.
- Package managers: pnpm, npm, and Bun.

**v3 preset and dry-run engine (`--preset`, `--dry-run`)** — the capability
engine shipped in 3.0.0. Only the six built-in presets below are available
through this surface, including the database and frontend options those
presets actually use (for example .NET 10 generated backends, MongoDB in
`node-express-clean-next`, and API-only `none` in `dotnet-clean-api`). Presets cannot be combined with
`--backend`, `--arch`, `--frontend`, or `--database` selection flags.
`--dry-run` with selection flags plans the equivalent v3 stack where a
faithful mapping exists and errors clearly where it does not; a bare
`--dry-run` plans the `dotnet-clean-react` preset.

### Built-in Presets

- `dotnet-clean-react`: .NET 10 Clean Architecture with PostgreSQL and React
- `node-fastify-clean-vue`: Node.js Fastify Clean Architecture with PostgreSQL and Vue 3
- `fastapi-modular-react`: Python FastAPI Modular Architecture with PostgreSQL and React
- `dotnet-clean-api`: .NET 10 Clean Architecture, API-only (no frontend)
- `node-express-clean-next`: Node.js Express Clean Architecture with MongoDB and Next.js
- `fastapi-modular-nuxt`: Python FastAPI Modular Architecture with SQLite and Nuxt 3

```bash
npx @thienhn/create-template my-app --preset node-fastify-clean-vue
npx @thienhn/create-template my-app --dry-run --preset node-fastify-clean-vue
```

For migration from v2, see the [v2 to v3 migration guide](docs/guides/v2-to-v3-migration.md).

## Interactive usage

```bash
npx @thienhn/create-template
```

The interactive flow asks for a project name, package manager, backend runtime, architecture, database, frontend framework, and optional AI tooling.

## Non-interactive usage

```bash
npx @thienhn/create-template my-app \
  --backend dotnet \
  --arch webapi-ddd \
  --frontend react \
  --database postgres \
  --package-manager pnpm \
  --yes
```

See the [command reference](docs/reference/commands.md) and [automation guide](docs/getting-started/automation.md) for every option and default.

## Trust and network boundaries

Use `--offline --no-ai` to use bundled blueprints while avoiding upstream-generator and dynamic-skill downloads:

```bash
npx @thienhn/create-template my-app --offline --no-ai --yes
```

Remote integrations and dynamic skills are optional. Template-P does not add telemetry to generated projects.

When the network is used, upstream generators and skill tooling are invoked
through `npx` at exact pinned versions, never a floating `latest` tag:
`create-vue@3.20261210.1`, `create-next-app@16.5.1`, and `skills@1.10.1`.
The pins live in `packages/cli/src/upstream.ts`; to update one, verify the new
version with `npm view <package> version`, scaffold a project with it, run the
test suite, and bump the pin in the same change. If an upstream generator
fails, or is skipped in offline mode, the CLI prints a warning naming the
generator and the bundled template or skills used instead, rather than
falling back silently.

Auto-installing a missing runtime is opt-in at a prompt and runs only
allowlisted system package-manager commands (`winget install`, `brew install`,
`sudo apt update`/`install`) as an executable plus argument array, without a
shell. Declining, or a failed install, falls back to manual download
instructions.

## Documentation

Start with the [documentation index](docs/README.md), then consult the installation, command, compatibility, and migration guides.

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Report vulnerabilities according to [SECURITY.md](SECURITY.md), not through public issues. Community support options are in [SUPPORT.md](SUPPORT.md).

## v3 architecture

The shipped v3 preset/dry-run capability engine follows the
[design specification](docs/superpowers/specs/2026-09-16-template-p-v3-capability-architecture-design.md).
Parts of that specification beyond the preset/dry-run surface (such as
lifecycle commands) remain planned work, not shipped behavior.

## 🌐 Case Study & Technical Blog

- 📌 **Project Case Study**: [Template-P Composable CLI Scaffolder Engine](https://thienhn.io.vn/projects/template-p-composable-cli-scaffolder-engine)
- 📖 **Deep-Dive Engineering Post**: [Building Template-P: Scaffolding Monorepos with NPX](https://thienhn.io.vn/blog/building-template-p-scaffolding-monorepos-with-npx)
- 👨‍💻 **Author Portfolio**: [ThienHN (thienhn0910.vercel.app)](https://thienhn.io.vn/)
- 🚀 **Explore More Projects**: [Portfolio Projects Showcase](https://thienhn.io.vn/projects)

## License

[MIT](LICENSE) © 2026 ThienHN0910.
