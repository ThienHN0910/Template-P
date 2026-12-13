import type { FileOperation } from '../operations.js';
import { DOCKER_IMAGES, NPM_VERSIONS } from '../../../versions.js';

/** Escape a command for embedding inside a double-quoted shell argument. */
export function escapeForDoubleQuotes(command: string): string {
  return command.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function getWorkspaceBaseOperations(
  projectName: string,
  packageManager: string,
  database = 'postgresql',
  frontend = 'react',
  backend = 'dotnet',
): FileOperation[] {
  const pmRun = packageManager === 'npm' ? 'npm run' : packageManager;
  // Run a script in one workspace package, per package manager.
  const pmWorkspaceRun = (pkg: string, script: string): string =>
    packageManager === 'npm'
      ? `npm run ${script} --workspace=${pkg}`
      : packageManager === 'bun'
        ? `bun run --filter ${pkg} ${script}`
        : `pnpm --filter ${pkg} ${script}`;

  const db = database.replace(/^database\//, '').toLowerCase();

  let envExampleContent = '';
  let composeContent: string | null = null;

  switch (db) {
    case 'mysql':
      envExampleContent = [
        `PROJECT_NAME=${projectName}`,
        'DB_HOST=localhost',
        'DB_PORT=3306',
        'DB_NAME=appdb',
        'DB_USER=root',
        'DB_PASSWORD=<db_password>',
        'DATABASE_URL=mysql://root:<db_password>@localhost:3306/appdb',
        ...(backend === 'dotnet' ? ['CONNECTION_STRING=Server=localhost;Port=3306;Database=appdb;User=root;Password=<db_password>;'] : []),
      ].join('\n') + '\n';

      composeContent = [
        'services:',
        '  mysql:',
            `    image: ${DOCKER_IMAGES.mysql}`,
        `    container_name: ${projectName}-mysql`,
        '    environment:',
        '      MYSQL_DATABASE: ${DB_NAME:-appdb}',
        '      MYSQL_ROOT_PASSWORD: ${DB_PASSWORD}',
        '    ports:',
        '      - "3306:3306"',
        '    volumes:',
        '      - mysqldata:/var/lib/mysql',
        '    healthcheck:',
        '      test: ["CMD-SHELL", "mysqladmin ping -h localhost"]',
        '      interval: 5s',
        '      timeout: 5s',
        '      retries: 5',
        '',
        'volumes:',
        '  mysqldata:',
        '',
      ].join('\n');
      break;

    case 'sqlserver':
      envExampleContent = [
        `PROJECT_NAME=${projectName}`,
        'DB_HOST=localhost',
        'DB_PORT=1433',
        'DB_NAME=appdb',
        'DB_USER=sa',
        'DB_PASSWORD=<db_password>',
        backend === 'python'
          ? 'DATABASE_URL=mssql+aioodbc://sa:<db_password>@localhost:1433/appdb?driver=ODBC+Driver+18+for+SQL+Server&TrustServerCertificate=yes'
          : 'DATABASE_URL=sqlserver://sa:<db_password>@localhost:1433/appdb',
        ...(backend === 'dotnet' ? ['CONNECTION_STRING=Server=localhost,1433;Database=appdb;User Id=sa;Password=<db_password>;TrustServerCertificate=True;'] : []),
      ].join('\n') + '\n';

      composeContent = [
        'services:',
        '  sqlserver:',
            `    image: ${DOCKER_IMAGES.sqlserver}`,
        `    container_name: ${projectName}-sqlserver`,
        '    environment:',
        '      - ACCEPT_EULA=Y',
        '      - MSSQL_SA_PASSWORD=${DB_PASSWORD}',
        '    ports:',
        '      - "1433:1433"',
        '    volumes:',
        '      - mssqldata:/var/opt/mssql',
        '    healthcheck:',
        '      test: ["CMD-SHELL", "/opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P \\"$MSSQL_SA_PASSWORD\\" -C -Q \\"SELECT 1\\" || /opt/mssql-tools/bin/sqlcmd -S localhost -U sa -P \\"$MSSQL_SA_PASSWORD\\" -Q \\"SELECT 1\\""]',
        '      interval: 10s',
        '      timeout: 5s',
        '      retries: 5',
        '',
        'volumes:',
        '  mssqldata:',
        '',
      ].join('\n');
      break;

    case 'mongodb':
      envExampleContent = [
        `PROJECT_NAME=${projectName}`,
        'DB_HOST=localhost',
        'DB_PORT=27017',
        'DB_NAME=appdb',
        'DB_USER=root',
        'DB_PASSWORD=<db_password>',
        'MONGODB_URI=mongodb://root:<db_password>@localhost:27017/appdb?authSource=admin',
        ...(backend === 'dotnet' ? ['CONNECTION_STRING=mongodb://root:<db_password>@localhost:27017/appdb?authSource=admin'] : []),
      ].join('\n') + '\n';

      composeContent = [
        'services:',
        '  mongodb:',
            `    image: ${DOCKER_IMAGES.mongodb}`,
        `    container_name: ${projectName}-mongodb`,
        '    environment:',
        '      MONGO_INITDB_ROOT_USERNAME: ${DB_USER:-root}',
        '      MONGO_INITDB_ROOT_PASSWORD: ${DB_PASSWORD}',
        '      MONGO_INITDB_DATABASE: ${DB_NAME:-appdb}',
        '    ports:',
        '      - "27017:27017"',
        '    volumes:',
        '      - mongodata:/data/db',
        '    healthcheck:',
        '      test: ["CMD-SHELL", "mongosh --eval \'db.runCommand({ ping: 1 })\' || mongo --eval \'db.runCommand({ ping: 1 })\'"]',
        '      interval: 5s',
        '      timeout: 5s',
        '      retries: 5',
        '',
        'volumes:',
        '  mongodata:',
        '',
      ].join('\n');
      break;

    case 'sqlite':
      envExampleContent = [
        `PROJECT_NAME=${projectName}`,
        backend === 'python' ? 'DATABASE_URL=sqlite+aiosqlite:///./app.db' : 'DATABASE_URL=file:./app.db',
        ...(backend === 'dotnet' ? ['CONNECTION_STRING=Data Source=app.db'] : []),
      ].join('\n') + '\n';
      composeContent = null;
      break;

    case 'none':
      envExampleContent = [
        `PROJECT_NAME=${projectName}`,
      ].join('\n') + '\n';
      composeContent = null;
      break;

    case 'postgresql':
    default:
      envExampleContent = [
        `PROJECT_NAME=${projectName}`,
        'DB_HOST=localhost',
        'DB_PORT=5432',
        'DB_NAME=appdb',
        'DB_USER=postgres',
        'DB_PASSWORD=<db_password>',
        'DATABASE_URL=postgresql://postgres:<db_password>@localhost:5432/appdb',
        ...(backend === 'dotnet' ? ['CONNECTION_STRING=Host=localhost;Port=5432;Database=appdb;Username=postgres;Password=<db_password>'] : []),
      ].join('\n') + '\n';

      composeContent = [
        'services:',
        '  postgres:',
            `    image: ${DOCKER_IMAGES.postgres}`,
        `    container_name: ${projectName}-postgres`,
        '    environment:',
        '      POSTGRES_DB: ${DB_NAME:-appdb}',
        '      POSTGRES_USER: ${DB_USER:-postgres}',
        '      POSTGRES_PASSWORD: ${DB_PASSWORD}',
        '    ports:',
        '      - "${DB_PORT:-5432}:5432"',
        '    volumes:',
        '      - pgdata:/var/lib/postgresql/data',
        '    healthcheck:',
        '      test: ["CMD-SHELL", "pg_isready -U ${DB_USER:-postgres} -d ${DB_NAME:-appdb}"]',
        '      interval: 5s',
        '      timeout: 5s',
        '      retries: 5',
        '',
        'volumes:',
        '  pgdata:',
        '',
      ].join('\n');
      break;
  }

  const hasFrontend = frontend !== 'none';
  const backendDev =
    backend === 'dotnet'
      ? 'dotnet run --project apps/backend/src/API/API.csproj'
      : backend === 'python'
        ? 'python -m uvicorn app.main:app --reload --app-dir apps/backend --port 5000'
        : pmWorkspaceRun('@project/backend', 'dev');
  const frontendDev = pmWorkspaceRun('@project/frontend', 'dev');

  const scripts: Record<string, string> = {
    'dev:backend': backendDev,
    ...(hasFrontend ? { 'dev:frontend': frontendDev } : {}),
    dev: hasFrontend
      ? `concurrently -n "BE,FE" "${escapeForDoubleQuotes(backendDev)}" "${escapeForDoubleQuotes(frontendDev)}"`
      : backendDev,
    ...(hasFrontend ? { 'build:frontend': pmWorkspaceRun('@project/frontend', 'build') } : {}),
    ...(backend === 'node' ? { 'build:backend': pmWorkspaceRun('@project/backend', 'build') } : {}),
    ...(composeContent !== null
      ? {
          'infra:up': 'docker compose -f infra/compose.yaml up -d',
          'infra:down': 'docker compose -f infra/compose.yaml down',
        }
      : {}),
    ...(backend === 'dotnet'
      ? {
          'db:migrate': 'dotnet run --project apps/backend/src/API/API.csproj -- --migrate',
          'db:seed': 'dotnet run --project apps/backend/src/API/API.csproj -- --seed',
        }
      : backend === 'node' && db !== 'mongodb' && db !== 'none'
        ? { 'db:migrate': packageManager === 'pnpm' ? 'pnpm --filter @project/backend exec prisma migrate dev' : 'cd apps/backend && npx prisma migrate dev' }
        : {}),
  };

  const rootPackageJson: Record<string, unknown> = {
    name: projectName,
    version: '1.0.0',
    private: true,
    type: 'module',
    // npm and bun read workspaces from package.json; pnpm uses
    // pnpm-workspace.yaml (emitted below).
    ...(packageManager === 'pnpm' ? {} : { workspaces: ['apps/*', 'packages/*'] }),
    scripts,
    devDependencies: {
      ...(hasFrontend ? { concurrently: NPM_VERSIONS.concurrently } : {}),
      typescript: NPM_VERSIONS.typescript,
    },
  };

  const gitignoreContent = [
    'node_modules/',
    'dist/',
    'build/',
    'bin/',
    'obj/',
    '__pycache__/',
    '.env',
    '.env.*',
    '!.env.example',
    '*.user',
    '*.suo',
  ].join('\n') + '\n';

  const installLines =
    backend === 'python'
      ? [`${packageManager} install`, 'pip install -r apps/backend/requirements.txt']
      : backend === 'dotnet'
        ? [`${packageManager} install`, 'dotnet restore apps/backend/Backend.sln']
        : [`${packageManager} install`];

  const readmeLines = [
    `# ${projectName}`,
    '',
    hasFrontend
      ? 'Full-stack project generated with [Template-P](https://github.com/ThienHN0910/Template-P).'
      : 'Backend API service generated with [Template-P](https://github.com/ThienHN0910/Template-P).',
    '',
    '## Getting Started',
    '',
    '```bash',
    '# 1. Install dependencies',
    ...installLines,
    '',
    '# 2. Configure environment',
    'cp .env.example .env',
  ];

  let step = 3;
  if (composeContent !== null) {
    readmeLines.push('', `# ${step}. Start database container`, `${pmRun} infra:up`);
    step += 1;
  }
  readmeLines.push(
    '',
    hasFrontend ? `# ${step}. Start development servers (backend + frontend)` : `# ${step}. Start development server`,
    `${pmRun} dev`,
    '```',
    '',
    'Backend API: http://localhost:5000/api/health' + (hasFrontend ? ' · Frontend: see terminal output for its URL.' : ''),
    '',
  );
  const readmeContent = readmeLines.join('\n');

  const operations: FileOperation[] = [
    { kind: 'createFile', path: 'package.json', content: JSON.stringify(rootPackageJson, null, 2) + '\n' },
    { kind: 'createFile', path: '.gitignore', content: gitignoreContent },
    { kind: 'createFile', path: '.env.example', content: envExampleContent },
  ];

  if (packageManager === 'pnpm') {
    operations.push({
      kind: 'createFile',
      path: 'pnpm-workspace.yaml',
      content:
        // pnpm 11 strictDepBuilds fails install (ERR_PNPM_IGNORED_BUILDS)
        // when a dependency build script is not reviewed here. The Node
        // preset's Prisma stack ships three: prisma (preinstall),
        // @prisma/engines and @prisma/client (postinstall). The client
        // postinstall is denied on purpose: the backend's own
        // postinstall already runs `prisma generate` against the schema.
        "packages:\n  - 'apps/*'\n  - 'packages/*'\nallowBuilds:\n  esbuild: true\n  prisma: true\n  '@prisma/engines': true\n  '@prisma/client': false\n",
    });
  }

  if (composeContent !== null) {
    operations.push({ kind: 'createFile', path: 'infra/compose.yaml', content: composeContent });
  }

  operations.push({ kind: 'createFile', path: 'README.md', content: readmeContent });

  return operations;
}
