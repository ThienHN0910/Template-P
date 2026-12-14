import { spawn } from 'node:child_process';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageDirectory = path.join(repositoryRoot, 'packages', 'cli');
const backend = process.env.MATRIX_BACKEND;
const architecture = process.env.MATRIX_ARCHITECTURE;
const packageManager = process.env.MATRIX_PACKAGE_MANAGER;
const preset = process.env.MATRIX_PRESET;

if (!preset && (!backend || !architecture || !packageManager)) {
  throw new Error(
    'Set MATRIX_PRESET, or MATRIX_BACKEND, MATRIX_ARCHITECTURE, and MATRIX_PACKAGE_MANAGER.',
  );
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const processHandle = spawn(command, args, { shell: process.platform === 'win32', stdio: 'inherit', ...options });
    processHandle.on('error', reject);
    processHandle.on('exit', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} ${args.join(' ')} exited with code ${code}.`));
      }
    });
  });
}

function runAndCapture(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const processHandle = spawn(command, args, {
      shell: process.platform === 'win32',
      stdio: ['ignore', 'pipe', 'inherit'],
      ...options,
    });
    let output = '';
    processHandle.stdout.on('data', (chunk) => {
      output += chunk;
    });
    processHandle.on('error', reject);
    processHandle.on('exit', (code) => {
      if (code === 0) {
        resolve(output);
      } else {
        reject(new Error(`${command} ${args.join(' ')} exited with code ${code}.`));
      }
    });
  });
}

async function waitForHealthyServer(url) {
  const deadline = Date.now() + 20_000;
  let lastError;

  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
      lastError = new Error(`Health endpoint returned ${response.status}.`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw lastError ?? new Error(`Timed out waiting for ${url}.`);
}

function start(command, args, cwd, env = process.env) {
  const processHandle = spawn(command, args, { cwd, stdio: 'inherit', env });
  return processHandle;
}

function stop(processHandle) {
  return new Promise((resolve, reject) => {
    if (processHandle.exitCode !== null) {
      resolve();
      return;
    }

    processHandle.once('error', reject);
    processHandle.once('exit', () => resolve());
    processHandle.kill();
  });
}

async function verifyHealth(projectDirectory) {
  let server;

  try {
    if (preset) {
      // Golden/experimental presets serve health on :5000. .NET presets run
      // the built API; the Node preset runs its compiled server.
      if (preset.startsWith('dotnet-')) {
        server = start(
          'dotnet',
          ['run', '--project', 'apps/backend/src/API/API.csproj', '--no-build'],
          projectDirectory,
        );
      } else {
        server = start(process.execPath, ['apps/backend/dist/server.js'], projectDirectory);
      }
      await waitForHealthyServer('http://127.0.0.1:5000/api/health');
    } else if (backend === 'node') {
      server = start(process.execPath, ['apps/backend/src/server.js'], projectDirectory);
      await waitForHealthyServer('http://127.0.0.1:4000/api/health');
    } else if (backend === 'dotnet') {
      server = start(
        'dotnet',
        ['run', '--project', 'apps/backend/BlankApi.csproj', '--urls', 'http://127.0.0.1:5050'],
        projectDirectory
      );
      await waitForHealthyServer('http://127.0.0.1:5050/api/health');
    } else {
      await run('python', ['-m', 'pip', 'install', '-r', 'requirements.txt'], {
        cwd: path.join(projectDirectory, 'apps', 'backend'),
      });
      server = start('python', ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', '8000'], path.join(projectDirectory, 'apps', 'backend'));
      await waitForHealthyServer('http://127.0.0.1:8000/api/health');
    }
  } finally {
    if (server) {
      await stop(server);
    }
  }
}

async function verifyGoldenDotnetBase(projectDirectory) {
  const databasePath = path.join(projectDirectory, 'matrix-auth.db');
  const pgConnection = process.env.MATRIX_CONNECTION_STRING;
  const env = {
    ...process.env,
    JWT_KEY: 'matrix-only-jwt-key-at-least-32-characters',
    DATABASE_PROVIDER: pgConnection ? 'PostgreSQL' : 'SQLite',
    CONNECTION_STRING: pgConnection ?? `Data Source=${databasePath}`,
    SEED_ADMIN_EMAIL: 'admin@example.com',
    SEED_ADMIN_PASSWORD: 'admin-password-123',
  };

  // Apply the shipped EF migration and seed against SQLite (or Postgres when
  // MATRIX_CONNECTION_STRING is set by the postgres-smoke CI job).
  await run(
    'dotnet',
    ['run', '--project', 'apps/backend/src/API/API.csproj', '--no-build', '--', '--seed'],
    { cwd: projectDirectory, env },
  );

  const server = start(
    'dotnet',
    ['run', '--project', 'apps/backend/src/API/API.csproj', '--no-build'],
    projectDirectory,
    env,
  );
  try {
    await waitForHealthyServer('http://127.0.0.1:5000/api/health');
    const ready = await fetch('http://127.0.0.1:5000/api/health/ready');
    if (!ready.ok) throw new Error(`/api/health/ready returned ${ready.status}.`);

    const register = await fetch('http://127.0.0.1:5000/api/v1/auth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'matrix@example.com',
        password: 'matrix-password-123',
        displayName: 'Matrix User',
      }),
    });
    if (!register.ok) throw new Error(`Register failed with ${register.status}.`);
    const session = await register.json();
    if (!session.accessToken || !session.refreshToken) {
      throw new Error('Register did not return accessToken and refreshToken.');
    }

    const refreshed = await fetch('http://127.0.0.1:5000/api/v1/auth/refresh', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    });
    if (!refreshed.ok) throw new Error(`Refresh failed with ${refreshed.status}.`);
    const rotated = await refreshed.json();

    const me = await fetch('http://127.0.0.1:5000/api/v1/auth/me', {
      headers: { authorization: `Bearer ${rotated.accessToken}` },
    });
    if (!me.ok) throw new Error(`Authenticated /me failed with ${me.status}.`);

    const anonymousCreate = await fetch('http://127.0.0.1:5000/api/v1/products', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Anonymous', description: 'Rejected', price: 1 }),
    });
    if (anonymousCreate.status !== 401) {
      throw new Error(`Anonymous product create returned ${anonymousCreate.status}, expected 401.`);
    }

    const create = await fetch('http://127.0.0.1:5000/api/v1/products', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${rotated.accessToken}`,
      },
      body: JSON.stringify({ name: 'Matrix Product', description: 'Real DB', price: 12.5 }),
    });
    if (create.status !== 201) throw new Error(`Product create failed with ${create.status}.`);
    const createdProduct = await create.json();

    const list = await fetch('http://127.0.0.1:5000/api/v1/products?search=Matrix', {
      headers: { authorization: `Bearer ${rotated.accessToken}` },
    });
    if (!list.ok) throw new Error(`Product list failed with ${list.status}.`);

    const updated = await fetch(`http://127.0.0.1:5000/api/v1/products/${createdProduct.id}`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${rotated.accessToken}`,
      },
      body: JSON.stringify({ name: 'Matrix Product v2', description: 'Updated', price: 19.99 }),
    });
    if (!updated.ok) throw new Error(`Product update failed with ${updated.status}.`);

    const deleted = await fetch(`http://127.0.0.1:5000/api/v1/products/${createdProduct.id}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${rotated.accessToken}` },
    });
    if (deleted.status !== 204) throw new Error(`Product delete returned ${deleted.status}, expected 204.`);

    const logout = await fetch('http://127.0.0.1:5000/api/v1/auth/logout', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${rotated.accessToken}`,
      },
      body: JSON.stringify({ refreshToken: rotated.refreshToken }),
    });
    if (logout.status !== 204) throw new Error(`Logout returned ${logout.status}, expected 204.`);
  } finally {
    await stop(server);
    if (!pgConnection) {
      await rm(databasePath, { force: true });
      await rm(`${databasePath}-shm`, { force: true });
      await rm(`${databasePath}-wal`, { force: true });
    }
  }
}

async function verifyMatrixEntry() {
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), 'template-p-matrix-'));
  let packedArtifact;

  try {
    const packageResult = JSON.parse(await runAndCapture('npm', ['pack', '--json'], { cwd: packageDirectory }));
    packedArtifact = path.join(packageDirectory, packageResult[0].filename);
    const harnessDirectory = path.join(temporaryDirectory, 'harness');

    await mkdir(harnessDirectory, { recursive: true });
    await writeFile(
      path.join(harnessDirectory, 'package.json'),
      JSON.stringify(
        {
          name: 'template-p-matrix-harness',
          private: true,
          dependencies: { '@thienhn/create-template': `file:${packedArtifact}` },
        },
        null,
        2
      ),
      'utf-8'
    );
    await run('npm', ['install'], { cwd: harnessDirectory });

    const cliPath = path.join(
      harnessDirectory,
      'node_modules',
      '.bin',
      process.platform === 'win32' ? 'create-template.cmd' : 'create-template'
    );
    const projectName = preset ? `matrix-${preset}` : `matrix-${backend}-${packageManager}`;
    await run(
      cliPath,
      preset
        ? [projectName, '--preset', preset]
        : [
            projectName,
            '--backend',
            backend,
            '--arch',
            architecture,
            '--frontend',
            'react',
            '--db',
            'none',
            '--pm',
            packageManager,
            '--yes',
            '--offline',
            '--no-ai',
          ],
      { cwd: harnessDirectory }
    );

    const projectDirectory = path.join(harnessDirectory, projectName);
    if (preset) {
      // Presets use pnpm: workspaces live in pnpm-workspace.yaml, not in
      // the root package.json.
      await access(path.join(projectDirectory, 'pnpm-workspace.yaml'));
    } else {
      const manifest = JSON.parse(await readFile(path.join(projectDirectory, 'package.json'), 'utf-8'));
      if (!Array.isArray(manifest.workspaces) || !manifest.workspaces.includes('apps/*')) {
        throw new Error('Scaffolded Project did not declare the expected apps workspace.');
      }
    }

    if (preset) {
      // Golden preset verification: install, build backend + frontend,
      // then run the backend and health-check it. DATABASE_URL is only
      // needed by `prisma generate` during the Node backend build; the
      // health endpoint does not touch a database.
      const env = {
        ...process.env,
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/appdb',
        JWT_KEY: 'matrix-only-jwt-key-at-least-32-characters',
      };
      await run('pnpm', ['install'], { cwd: projectDirectory, env });
      if (preset.startsWith('dotnet-')) {
        await run('pnpm', ['quality:check'], { cwd: projectDirectory, env });
        await run(cliPath, ['doctor'], { cwd: projectDirectory, env });
        await run(cliPath, ['add', 'storage/s3', '--dry-run'], { cwd: projectDirectory, env });
        await run('dotnet', ['build', 'apps/backend/Backend.sln'], { cwd: projectDirectory, env });
        await run('dotnet', ['test', 'apps/backend/Backend.sln', '--no-build'], {
          cwd: projectDirectory,
          env,
        });
      } else {
        await run('pnpm', ['--filter', '@project/backend', 'build'], {
          cwd: projectDirectory,
          env,
        });
      }
      if (!preset.endsWith('-api')) {
        await run('pnpm', ['--filter', '@project/frontend', 'build'], {
          cwd: projectDirectory,
          env,
        });
        if (preset.startsWith('dotnet-')) {
          await run('pnpm', ['lint'], { cwd: projectDirectory, env });
          await run('pnpm', ['format:check'], { cwd: projectDirectory, env });
          await run('pnpm', ['test:frontend'], { cwd: projectDirectory, env });
        }
      }
    } else {
      await run(packageManager, ['install'], { cwd: projectDirectory });
      await run(packageManager, ['run', 'build'], { cwd: projectDirectory });
    }
    if (preset?.startsWith('dotnet-')) {
      await verifyGoldenDotnetBase(projectDirectory);
    } else {
      await verifyHealth(projectDirectory);
    }
  } finally {
    if (packedArtifact) {
      await rm(packedArtifact, { force: true });
    }
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

await verifyMatrixEntry();
