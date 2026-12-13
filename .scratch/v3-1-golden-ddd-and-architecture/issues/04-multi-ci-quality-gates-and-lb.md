# 04: Multi-CI providers, customizable code-quality gates, and Load Balancer Compose

**What to build:** Add CLI options for selecting CI providers (`--ci github|gitlab|both|none`) and customizing clean-code limits (`--max-file-lines`, `--max-fn-lines`), emit matching ESLint and cross-stack line-count/complexity quality gates into GitHub Actions and/or GitLab CI configurations, and enhance Golden Docker Compose with opt-in profiles for MinIO (S3-compatible), Redis, Mailpit, OpenTelemetry Collector, and an Nginx multi-replica load balancer.

**Blocked by:** 02: Golden Backend DDD ports, RBAC, refresh tokens, and Products CRUD, 03: Golden Frontend complete shell (Vue 3 & React)

**Status:** ready-for-agent

- [ ] CLI accepts `--ci`, `--max-file-lines`, and `--max-fn-lines`, persists them in `template-p.config.json`, and reflects them in dry-run plans.
- [ ] Generated GitHub Actions and/or GitLab CI pipelines enforce configured file-length and function-length thresholds alongside build/test/lint checks.
- [ ] Generated `infra/compose.yaml` keeps default startup lightweight and defines clean opt-in profiles (`storage`, `cache`, `email`, `otel`, `lb`) plus Nginx upstream load-balancing config.
