import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  NPM_VERSIONS,
  NUGET_NET8_VERSIONS,
  NUGET_VERSIONS,
  PYTHON_VERSIONS,
} from '../src/versions.js';

/**
 * Drift guard: template manifests under templates/ must declare exactly the
 * versions in src/versions.ts (the single source of truth the composer
 * layers emit). Dependabot only sees the manifests, so its bumps fail this
 * test until versions.ts is mirrored in the same change — by design.
 */
const templatesDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../templates',
);

function walk(dir: string, predicate: (name: string) => boolean): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'skills' || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, predicate));
    else if (predicate(entry.name)) out.push(full);
  }
  return out;
}

describe('version drift guard', () => {
  it('template package.json files match NPM_VERSIONS', () => {
    const mismatches: string[] = [];
    for (const file of walk(templatesDir, (n) => n === 'package.json')) {
      const relativeFile = path.relative(templatesDir, file).replace(/\\/g, '/');
      const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const section of ['dependencies', 'devDependencies']) {
        for (const [name, declared] of Object.entries<string>(manifest[section] ?? {})) {
          // vue-tsc does not support the TypeScript 7 API yet, so the
          // Vue template pins the 6.x line like the golden frontends.
          const canonical =
            name === 'typescript' && relativeFile.includes('frontend/vue3-vite')
              ? NPM_VERSIONS['typescript-6']
              : (NPM_VERSIONS as Record<string, string>)[name];
          if (canonical && declared !== canonical) {
            mismatches.push(
              `${relativeFile}: ${name} is ${declared}, versions.ts says ${canonical}`,
            );
          }
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('template csproj files match the NuGet map for their target framework', () => {
    const mismatches: string[] = [];
    for (const file of walk(templatesDir, (n) => n.endsWith('.csproj'))) {
      const content = fs.readFileSync(file, 'utf8');
      const map = content.includes('<TargetFramework>net8.0</TargetFramework>')
        ? (NUGET_NET8_VERSIONS as Record<string, string>)
        : (NUGET_VERSIONS as Record<string, string>);
      for (const match of content.matchAll(
        /<PackageReference Include="([^"]+)" Version="([^"]+)"/g,
      )) {
        const canonical = map[match[1]];
        if (canonical && match[2] !== canonical) {
          mismatches.push(
            `${path.relative(templatesDir, file)}: ${match[1]} is ${match[2]}, versions.ts says ${canonical}`,
          );
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('template requirements.txt files match PYTHON_VERSIONS floors', () => {
    const mismatches: string[] = [];
    for (const file of walk(templatesDir, (n) => n === 'requirements.txt')) {
      for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
        const match = line.trim().match(/^([A-Za-z0-9_.-]+)(?:\[[^\]]+\])?>=(.+)$/);
        if (!match) continue;
        const canonical = (PYTHON_VERSIONS as Record<string, string>)[match[1].toLowerCase()];
        if (canonical && match[2].trim() !== canonical) {
          mismatches.push(
            `${path.relative(templatesDir, file)}: ${match[1]} floor is ${match[2].trim()}, versions.ts says ${canonical}`,
          );
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('dead templates/v3 tree stays deleted', () => {
    expect(fs.existsSync(path.join(templatesDir, 'v3'))).toBe(false);
  });
});
