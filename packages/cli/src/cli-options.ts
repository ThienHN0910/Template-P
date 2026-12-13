/**
 * Resolve an option that has a long form and an alias (for example
 * `--database` / `--db`). Passing both with different values is a user
 * error: silently picking one would scaffold a different stack than the
 * user asked for.
 */
export function resolveAliasedOption<T extends string>(
  primary: T | undefined,
  alias: T | undefined,
  primaryFlag: string,
  aliasFlag: string,
): T | undefined {
  if (primary !== undefined && alias !== undefined && primary !== alias) {
    throw new Error(
      `Conflicting options: ${primaryFlag} is "${primary}" but ${aliasFlag} is "${alias}". Pass only one of them.`,
    );
  }
  return primary ?? alias;
}
