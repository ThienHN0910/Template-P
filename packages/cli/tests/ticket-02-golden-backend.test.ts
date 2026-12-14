import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { scaffoldStack } from '../src/engine/scaffolder.js';
import { BUILTIN_PRESETS } from '../src/engine/configuration/presets.js';

const execFileAsync = promisify(execFile);
const tempDirs: string[] = [];

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

describe('Ticket 02 Golden Backend DDD, RBAC, and Ports', () => {
  it('scaffolds clean Backend.sln, DDD ports/adapters, and passes dotnet test', async () => {
    const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'tp-golden-be-'));
    tempDirs.push(root);
    const target = path.join(root, 'app');

    await scaffoldStack(structuredClone(BUILTIN_PRESETS['dotnet-clean-api']), target);

    const sln = fs.readFileSync(path.join(target, 'apps/backend/Backend.sln'), 'utf8');
    expect(sln.match(/\{55555555-5555-5555-5555-555555555555\}\.Release\|Any CPU\.Build\.0/g)).toHaveLength(1);
    expect(sln).toContain('{77777777-7777-7777-7777-777777777777}.Debug|Any CPU.Build.0');

    for (const rel of [
      'apps/backend/src/Domain/Entities/Role.cs',
      'apps/backend/src/Domain/Entities/Permission.cs',
      'apps/backend/src/Domain/Entities/RefreshToken.cs',
      'apps/backend/src/Application/Common/Interfaces/Ports.cs',
      'apps/backend/src/Infrastructure/Storage/LocalDiskStorageService.cs',
      'apps/backend/src/Infrastructure/Storage/S3StorageService.cs',
      'apps/backend/src/Infrastructure/Email/EmailSenders.cs',
      'apps/backend/src/Infrastructure/Cache/CacheServices.cs',
      'apps/backend/src/Infrastructure/Jobs/ChannelBackgroundJobQueue.cs',
      'apps/backend/src/API/Middleware/CorrelationIdMiddleware.cs',
      'apps/backend/src/API/Controllers/StorageController.cs',
      'apps/backend/src/API/Controllers/AdminController.cs',
      'apps/backend/src/API/API.http',
    ]) {
      expect(fs.existsSync(path.join(target, rel)), rel).toBe(true);
    }

    const programCs = fs.readFileSync(path.join(target, 'apps/backend/src/API/Program.cs'), 'utf8');
    expect(programCs).toContain('MapScalarApiReference');

    const { stdout } = await execFileAsync(
      'dotnet',
      ['test', 'apps/backend/Backend.sln'],
      { cwd: target, timeout: 120000 },
    );
    expect(stdout).toMatch(/Passed|total:\s*[1-9]/i);
  }, 120000);
});
