import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { scaffoldStack } from '../src/engine/scaffolder.js';
import { BUILTIN_PRESETS } from '../src/engine/configuration/presets.js';

const tempDirs: string[] = [];

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

describe('Ticket 03 Golden Frontend Complete Shell (React & Vue)', () => {
  it('scaffolds complete api-client with single-flight refresh, CRUD, RBAC, and upload', async () => {
    const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'tp-golden-fe-client-'));
    tempDirs.push(root);
    const target = path.join(root, 'app');

    await scaffoldStack(structuredClone(BUILTIN_PRESETS['dotnet-clean-react']), target);

    const apiIndex = fs.readFileSync(path.join(target, 'packages/api-client/src/index.ts'), 'utf8');
    for (const method of [
      'refresh(',
      'logout(',
      'updateProfile(',
      'changePassword(',
      'updateProduct(',
      'deleteProduct(',
      'uploadFile(',
      'getAdminUsers(',
      'getAdminRoles(',
      'assignUserRoles(',
    ]) {
      expect(apiIndex, method).toContain(method);
    }
    expect(apiIndex).toContain('refreshPromise');
  });

  it('scaffolds React complete shell with Admin RBAC, Profile, i18n, Dark mode, and CRUD', async () => {
    const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'tp-golden-fe-react-'));
    tempDirs.push(root);
    const target = path.join(root, 'app');

    await scaffoldStack(structuredClone(BUILTIN_PRESETS['dotnet-clean-react']), target);

    for (const rel of [
      'apps/frontend/src/lib/i18n.ts',
      'apps/frontend/src/lib/theme.ts',
      'apps/frontend/src/prefs.tsx',
      'apps/frontend/src/pages/AdminPage.tsx',
      'apps/frontend/src/pages/ProfilePage.tsx',
    ]) {
      expect(fs.existsSync(path.join(target, rel)), rel).toBe(true);
    }

    const i18n = fs.readFileSync(path.join(target, 'apps/frontend/src/lib/i18n.ts'), 'utf8');
    expect(i18n).toContain('vi:');
    expect(i18n).toContain('en:');
  });

  it('scaffolds Vue complete shell with Admin RBAC, Profile, i18n, Dark mode, and CRUD', async () => {
    const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'tp-golden-fe-vue-'));
    tempDirs.push(root);
    const target = path.join(root, 'app');

    await scaffoldStack(structuredClone(BUILTIN_PRESETS['dotnet-clean-vue']), target);

    for (const rel of [
      'apps/frontend/src/lib/i18n.ts',
      'apps/frontend/src/lib/theme.ts',
      'apps/frontend/src/stores/prefs.ts',
      'apps/frontend/src/views/AdminView.vue',
      'apps/frontend/src/views/ProfileView.vue',
    ]) {
      expect(fs.existsSync(path.join(target, rel)), rel).toBe(true);
    }

    const router = fs.readFileSync(path.join(target, 'apps/frontend/src/router.ts'), 'utf8');
    expect(router).toContain("name: 'admin'");
    expect(router).toContain("name: 'profile'");
    expect(router).toContain('requiresAdmin');
  });
});
