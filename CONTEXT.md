# CONTEXT.md: Template-P CLI Engine

## Domain glossary

- **CLI Engine**: The interactive command-line coordinator in `packages/cli`. It gathers prompts, validates selections, performs environment checks, and copies or transforms templates.
- **Preflight Check**: The process that checks for the required command-line runtime and version on the host before scaffolding.
- **Runtime Installer**: The component that offers or invokes operating-system package-manager commands, such as `winget`, `brew`, or `apt`, with a fallback download link when a required runtime is missing.
- **Template Blueprint**: A static or dynamic project template in `templates/backend/*`, `templates/frontend/*`, or `templates/skills/*`.
- **Scaffolded Project**: The full-stack monorepo created for a user, typically containing `apps/backend`, `apps/frontend`, documentation, and optional AI-agent configuration.
- **Hybrid Scaffolder**: The current v2 approach that can invoke an official upstream generator for a frontend, then apply Template-P layers such as themes, styling, i18n, API-client, and proxy configuration. It uses bundled templates when offline or when an upstream invocation cannot be used.
- **Dynamic Skills Engine**: The current v2 integration that can invoke `skills.sh` through the pinned `skills` CLI (see `packages/cli/src/upstream.ts`) to retrieve optional skills for a developer machine.
- **AI Agent Bundle**: Optional AI skills, agent instruction files, and MCP-server configuration included in a scaffolded project.
- **Golden Base**: The maintained `.NET 10` Clean Architecture full-stack baseline (`dotnet-clean-vue`, `dotnet-clean-react`, `dotnet-clean-api`) verified end to end in CI.
  _Avoid_: flagships, canonical template
- **Capability Port**: A Domain or Application interface in a generated project (`IStorageService`, `IEmailSender`, `ICacheService`, `IBackgroundJobQueue`) that isolates core business logic from third-party infrastructure.
  _Avoid_: service wrapper, driver interface
- **Third-Party Adapter**: A replaceable Infrastructure implementation wired at a Capability Port seam (for example S3/R2, Redis, SMTP/Resend, or local zero-infra defaults).
  _Avoid_: plugin, provider hack
- **Lifecycle Command**: A CLI command (`create`, `list`, `explain`, `doctor`, `add`) that inspects or safely mutates a Scaffolded Project using its recorded manifest.
  _Avoid_: upgrade hook, script runner
- **Quality Gate**: Automated line-count, function-length, complexity, lint, and format checks emitted into a Scaffolded Project's CI configuration.
- **Support Tier**: The evidence-backed status (`verified`, `experimental`, `deprecated`) recorded in a capability definition and generated project manifest.

## Core invariants

1. The CLI handles a missing runtime without an unhandled crash and provides guidance or an installation option.
2. A project name must comply with npm package-name rules: lowercase, hyphenated where needed, and without unsupported special characters.
3. Frontend blueprints include the current v2 theme and i18n configuration selected by the CLI.
4. DDD backend blueprints keep Domain, Application, Infrastructure, and Presentation/API layers separate, with third-party integrations behind Capability Ports.
5. Experimental presets never claim `verified` support in generated manifests.

## Scope note

These terms describe both the deprecated v2 selection surface and the v3.1 capability engine (`list`, `explain`, `doctor`, `add`, presets, `--dry-run`, `--ai-context`, and customizable CI quality gates) evolving from the
[approved design specification](docs/superpowers/specs/2026-09-16-template-p-v3-capability-architecture-design.md).
Conservative `diff`, `upgrade`, and the preview plugin SDK remain planned work. Database or frontend options used by a preset
(for example MongoDB or an API-only frontend) are preset-only and are not
default-flow selections.
