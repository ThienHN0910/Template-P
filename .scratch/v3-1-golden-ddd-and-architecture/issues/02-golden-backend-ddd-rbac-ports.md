# 02: Golden Backend DDD ports, RBAC, refresh tokens, and Products CRUD

**What to build:** Upgrade the Golden .NET 10 Clean Architecture backend into a complete DDD Ports-and-Adapters application: fix the solution file, add database-backed refresh-token rotation and policy-based RBAC (`Roles` and `Permissions`), complete `Products` CRUD with pagination and search plus `201 Created` on registration, add the production API baseline (global ProblemDetails, Correlation IDs, rate limiting, structured logging, liveness/readiness checks), and isolate third-party infrastructure behind Domain/Application ports (`IStorageService` LocalDisk + S3/R2, `IEmailSender` Console + SMTP/Resend, `ICacheService` Memory + Redis, `IBackgroundJobQueue` Channel worker, and OpenTelemetry option), verified by xUnit integration tests.

**Blocked by:** 01: Deepen CLI dispatcher, installer seam, engine composition, and v2 fixes

**Status:** ready-for-agent

- [ ] Generated solution builds cleanly in Debug/Release with both PostgreSQL and SQLite migration projects properly configured.
- [ ] Auth supports register (`201`), login, single-use refresh-token rotation, logout revocation, and policy-based RBAC (`/admin/users`, `/admin/roles`).
- [ ] Products endpoints support paginated/searchable `GET`, `GET {id}`, `POST`, `PUT`, and `DELETE`, plus `/storage/upload` and file retrieval via `IStorageService`.
- [ ] Production baseline middleware enforces ProblemDetails, Correlation ID headers, rate limiting, and `/api/health` + `/api/health/ready`.
- [ ] Zero-infra default adapters (`LocalDisk`, `Console`, `MemoryCache`, `Channel<T>`) run out of the box while S3/R2, SMTP/Resend, Redis, and OTel adapters activate via config/env without touching Domain or Application.
- [ ] Generated xUnit integration suite compiles and passes against all new auth, RBAC, CRUD, and storage behaviors.
