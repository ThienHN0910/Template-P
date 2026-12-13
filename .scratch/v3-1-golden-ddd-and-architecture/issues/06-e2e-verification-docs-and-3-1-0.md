# 06: End-to-end verification matrix, documentation, and 3.1.0 release preparation

**What to build:** Expand CI and local verification to exercise CLI entrypoint invocation, real PostgreSQL/Compose smoke checks, and updated golden frontend/backend verification, synchronize all public documentation (`README.md`, `packages/cli/README.md`, `CHANGELOG.md`, command reference, compatibility contract, migration guide), bump package version to `3.1.0`, and verify the packed npm artifact is release-ready.

**Blocked by:** 05: CLI lifecycle commands (list, explain, doctor, add)

**Status:** ready-for-agent

- [ ] Automated tests exercise the real CLI entrypoint (`--ai-context`, `list`, `explain`, `doctor`, `add`, `--ci`, `--max-file-lines`, `--max-fn-lines`, error exits).
- [ ] CI scaffold matrix covers updated golden CRUD/auth/frontend/quality-gate checks and a PostgreSQL/Compose verification job.
- [ ] `pnpm verify` (content policy, typecheck, full test suite, build) and `npm pack --dry-run` pass cleanly with version `3.1.0`.
- [ ] Documentation and `CHANGELOG.md` accurately reflect all 3.1.0 features, honest support tiers, and release instructions.
