# 05: CLI lifecycle commands (list, explain, doctor, add)

**What to build:** Implement the v3.1 lifecycle subcommands `list`, `explain <capability>`, `doctor`, and `add <capability>` (`storage/s3`, `cache/redis`, `email/smtp`, `observability/otel`, `ci/github`, `ci/gitlab`, `infra/lb`) on the deepened CLI dispatcher and manifest model, supporting `--dry-run` previews, clean working-tree checks, and non-destructive manifest updates.

**Blocked by:** 01: Deepen CLI dispatcher, installer seam, engine composition, and v2 fixes, 04: Multi-CI providers, customizable code-quality gates, and Load Balancer Compose

**Status:** ready-for-agent

- [ ] `list` displays available presets, capabilities, and honest support tiers; `explain <capability>` prints capability metadata, dependencies, and requirements.
- [ ] `doctor` inspects host runtimes (`.NET 10`, `Node 22.13+`, `Python 3.13`, `Git`, `Docker`) and an optional project manifest in read-only mode.
- [ ] `add <capability>` safely enables or emits supported capabilities into an existing Golden Base project, supports `--dry-run`, refuses dirty Git trees or modified managed files unless `--force`, and updates `.template-p/manifest.json` + `template-p.config.json`.
- [ ] Lifecycle commands are covered by automated unit and integration tests via the CLI dispatch seam.
