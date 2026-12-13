# 03: Golden Frontend complete shell (Vue 3 & React)

**What to build:** Upgrade both Golden Vue 3 and React frontends and the shared `@project/api-client` package to cover real-world full-stack workflows: automatic single-flight token refresh retry on 401 responses, full Products CRUD with search, pagination, create/edit/delete, and image upload through the backend Storage port, an Admin RBAC management page, a Profile page, Dark/Light theme toggle, `en`/`vi` i18n switching, and toast/error handling, verified by Vitest tests and production builds.

**Blocked by:** 02: Golden Backend DDD ports, RBAC, refresh tokens, and Products CRUD

**Status:** ready-for-agent

- [ ] `@project/api-client` exposes typed auth, refresh, RBAC, products CRUD/pagination, and storage upload endpoints with automatic refresh retry.
- [ ] Both Vue 3 and React golden frontends ship Login, Register, Dashboard (Products CRUD + search + pagination + image upload), Admin RBAC, and Profile views behind route guards.
- [ ] Both frontends support Dark/Light theme persistence, `en`/`vi` i18n switching, and toast/error state handling.
- [ ] Generated frontend Vitest suites, ESLint, Prettier, and TypeScript builds pass cleanly.
