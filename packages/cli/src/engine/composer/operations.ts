import type { VirtualFileSystem } from './virtual-fs.js';

export type FileOperation =
  | { kind: 'createFile'; path: string; content: string }
  | { kind: 'mergeJson'; path: string; data: Record<string, unknown> };

export function applyOperations(vfs: VirtualFileSystem, operations: FileOperation[]): void {
  for (const op of operations) {
    if (op.kind === 'createFile') {
      vfs.writeFile(op.path, op.content);
    } else if (op.kind === 'mergeJson') {
      let existing: Record<string, unknown> = {};
      if (vfs.exists(op.path)) {
        try {
          existing = JSON.parse(vfs.readText(op.path));
        } catch (err) {
          throw new Error(
            `Cannot merge into ${op.path}: existing content is not valid JSON (${err instanceof Error ? err.message : String(err)}).`,
          );
        }
      }

      const merged = deepMerge(existing, op.data);
      vfs.writeFile(op.path, JSON.stringify(merged, null, 2) + '\n');
    }
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepMerge(target: unknown, source: unknown): unknown {
  // Arrays and scalars replace wholesale; only plain objects merge.
  // (Index-wise array merging would silently keep stale entries.)
  if (!isPlainRecord(target) || !isPlainRecord(source)) {
    return source;
  }
  const output: Record<string, unknown> = { ...target };
  for (const key of Object.keys(source)) {
    output[key] = key in target ? deepMerge(target[key], source[key]) : source[key];
  }
  return output;
}
