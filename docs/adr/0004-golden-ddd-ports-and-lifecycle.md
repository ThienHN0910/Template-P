# 4. Golden DDD Ports, Self-Contained Auth, and Honest Support Tiers

**Status:** accepted
**Date:** 2026-12-14

The original v3 specification deferred authentication to OIDC-only in v3.1 and listed all built-in matrix profiles as `verified`, which left newly scaffolded projects without a runnable out-of-the-box auth/RBAC flow and caused unverified experimental presets to report `verified` in generated manifests.

We decided to:

1. Ship self-contained JWT access tokens, DB-persisted refresh-token rotation, and policy-based RBAC (`Roles` and `Permissions`) directly in the Golden Base so generated apps run end to end without an external identity provider, while keeping OIDC as a future additive adapter.
2. Separate all third-party infrastructure (`IStorageService` for Local/S3/R2, `IEmailSender` for Console/SMTP/Resend, `ICacheService` for Memory/Redis, `IBackgroundJobQueue` for `Channel<T>`, OpenTelemetry, and Nginx load balancing) behind Domain/Application Capability Ports with zero-infra default adapters and opt-in Docker Compose profiles or `create-template add <capability>`.
3. Derive `supportTier` honestly in the capability resolver and manifest (`verified` only for Golden Base presets; `experimental` for frozen Node/Python presets) rather than removing experimental presets mid-3.x.

## Consequences

- Teams adopting a Golden Base project can swap S3 for Cloudflare R2, MemoryCache for Redis, or ConsoleEmail for SMTP/Resend purely through Infrastructure adapters and configuration without touching Domain or Application code.
- Legacy v2 deprecation remains intact until v4.0.0, with critical v2 bugs patched in 3.1.0.
