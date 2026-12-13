/**
 * Pinned versions for upstream generators and skill tooling invoked via npx.
 *
 * These are exact versions on purpose: the CLI must never resolve a floating
 * tag such as `latest` at scaffold time, because that would run whatever code
 * was published most recently without review. To update a pin, check the new
 * version (`npm view <package> version`), scaffold a project with it, run the
 * test suite, then bump the version here in the same change.
 *
 * Pins verified against the npm registry on 2026-12-13.
 */
export const UPSTREAM_PACKAGE_VERSIONS = {
  'create-vue': '3.20261210.1',
  'create-next-app': '16.5.1',
  skills: '1.10.1',
} as const;

export type UpstreamPackage = keyof typeof UPSTREAM_PACKAGE_VERSIONS;

/** Exact `name@version` spec passed to npx for an upstream package. */
export function pinnedNpxSpec(pkg: UpstreamPackage): string {
  return `${pkg}@${UPSTREAM_PACKAGE_VERSIONS[pkg]}`;
}

export type UpstreamFallbackReason = 'offline' | 'failed';

/**
 * Warning shown when an upstream generator is skipped or fails and the CLI
 * falls back to bundled content. `fallback` is a complete clause describing
 * what happens instead, e.g. "using the bundled vue3-vite template instead".
 */
export function upstreamFallbackWarning(
  spec: string,
  reason: UpstreamFallbackReason,
  fallback: string
): string {
  return reason === 'offline'
    ? `Warning: offline mode, skipping upstream generator ${spec}; ${fallback}.`
    : `Warning: upstream generator ${spec} failed; ${fallback}.`;
}

export function warnUpstreamFallback(
  spec: string,
  reason: UpstreamFallbackReason,
  fallback: string
): void {
  console.warn(upstreamFallbackWarning(spec, reason, fallback));
}
