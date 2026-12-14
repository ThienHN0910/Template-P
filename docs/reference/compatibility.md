# Default-flow (v2) compatibility contract

The interactive CLI offers the combinations listed below. The automated contract is intentionally narrower than every upstream latest release: it verifies safe CLI input and generated root-workspace metadata. Full scaffold -> install -> build verification is required before a combination is described as production-verified.

## Current baseline

| Concern | Current v2 baseline |
| --- | --- |
| Node.js running the published CLI | 22.13 or later |
| Node.js running repository checks | 22.13 or later |
| CLI package manager in repository CI | pnpm 11.15.1 |
| Generated JavaScript workspace managers | pnpm, npm, Bun |
| Offered backend families | .NET 8, Node.js, FastAPI |
| Offered frontend families | Vue, React, Next.js, Nuxt |
| Offered databases | PostgreSQL, MySQL, SQLite, none |

The CLI contract tests validate input rules and generated workspace metadata without network access. Upstream generators and dynamic-skill installation are integrations invoked at exact pinned versions (`create-vue@3.20261210.1`, `create-next-app@16.5.1`, `skills@1.10.1`, pinned in `packages/cli/src/upstream.ts`), never a floating `latest` tag. If one fails or is skipped offline, the CLI warns and names the bundled fallback it used. Use them only with network access you trust.

## Full scaffold, install, and build evidence

[`scaffold-matrix.yml`](../../.github/workflows/scaffold-matrix.yml) runs a packed-artifact smoke workflow with `--offline --no-ai` for these combinations:

| Surface | Selection / Preset | Verified Checks |
| --- | --- | --- |
| Golden preset | `dotnet-clean-vue` (.NET 10) | Scaffold, install, build, tests, lint/format, `quality:check`, EF migrations, RBAC/refresh/product CRUD smoke |
| Golden preset | `dotnet-clean-react` (.NET 10) | Scaffold, install, build, tests, lint/format, `quality:check`, EF migrations, RBAC/refresh/product CRUD smoke |
| Golden preset | `dotnet-clean-api` (.NET 10) | Scaffold, install, build, tests, format, `quality:check`, PostgreSQL + SQLite migrations, auth/CRUD smoke |
| Experimental preset | `node-fastify-clean-vue` | Scaffold, install, build, health check |
| Legacy v2 | Node.js `blank` (`npm`) | Scaffold, install, build, health check |
| Legacy v2 | .NET 8 `blank` (`pnpm`) | Scaffold, install, build, health check |
| Legacy v2 | FastAPI `blank` (`npm`) | Scaffold, install, build, health check |

These are the only current combinations with the repository's full scaffold, install, and build CI evidence. All other selectable combinations are offered behavior, but are not production-verified by this matrix.

## Stability channels

- **Current and bundled:** the published CLI and vendored fallback blueprints.
- **Verified by the full matrix:** only the combinations listed above.
- **Experimental integration points:** pinned remote upstream generators and dynamically fetched skills.
- **Shipped separately:** the v3 preset/dry-run and lifecycle capability engine in CLI 3.1.0 (seven built-in presets: three golden .NET 10 Clean presets verified end to end in CI, the rest experimental/frozen and reported with `supportTier: "experimental"` in `.template-p/manifest.json`), plus `list`, `explain`, `doctor`, and `add` commands, `--ci`, and `--max-file-lines` / `--max-fn-lines` quality gates. The default v2 flow is deprecated. Upgrade workflows (`diff`, `upgrade`) and the plugin SDK remain planned work.

Generated projects record no telemetry. Consumers remain responsible for reviewing third-party code, credentials, and deployment settings before production use.
