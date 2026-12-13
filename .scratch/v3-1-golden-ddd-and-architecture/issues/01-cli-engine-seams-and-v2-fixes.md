# 01: Deepen CLI dispatcher, installer seam, engine composition, and v2 fixes

**What to build:** Extract an in-process CLI command dispatcher behind injectable adapters, isolate runtime checks behind a command-runner seam aligned to .NET 10 / Python 3.13 / Node 22+, collapse golden vs experimental composer seams and duplicate EF Core provider layers, unify AI-context ownership, report honest `experimental` support tiers in manifests for frozen presets, and patch the three critical legacy v2 bugs (frontend proxy port token replacement, `.NET --db none` startup crash, and sanitized v2 MCP configuration).

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] In-process CLI dispatcher handles `create`, `--preset`, `--dry-run`, `--ai-context`, and `--ci` / line-limit flags without `process.exit`, and `--dry-run` defaults match live execution.
- [ ] Runtime inspector checks .NET 10, Node 22.13+, and Python 3.13+ through an injectable command-runner adapter.
- [ ] Scaffolder dispatches golden vs experimental composition cleanly without redundant overwrites, and one parameterized EF module replaces the four duplicate EF provider modules.
- [ ] AI-context generation lives behind one module without duplicate `AGENTS.md`/`CLAUDE.md` builders in workspace layers.
- [ ] Experimental presets emit `supportTier: "experimental"` in generated manifests while golden presets emit `"verified"`.
- [ ] Legacy v2 replaces `__BE_PORT__` in frontend files, handles `--db none` on .NET without SQLite errors, and ships a sanitized pinned v2 MCP template.
