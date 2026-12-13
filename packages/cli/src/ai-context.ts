import fs from 'node:fs';
import path from 'node:path';
import { MCP_SERVER_VERSIONS } from './versions.js';

/**
 * AI-native context bundle (Phase C).
 *
 * One curated set of agent-facing files, used in two places:
 *  - golden presets ship it as part of the scaffolded base;
 *  - `--ai-context [dir]` drops it into an EXISTING project without
 *    scaffolding an app.
 *
 * The bundle is deliberately small: a shared guide (AGENTS.md), thin
 * per-tool pointers (CLAUDE.md, Cursor rules, Copilot instructions),
 * six curated skills under `.agents/skills/`, and an MCP config with
 * pinned server versions. It replaces the old approach of fetching
 * dozens of third-party skills at scaffold time.
 */

export type AiContextFrontend = 'vue' | 'react' | 'none' | 'generic';

export interface AiContextStack {
  projectName: string;
  frontend: AiContextFrontend;
  /** e.g. 'postgresql' | 'sqlite' | 'generic' */
  database: string;
  packageManager: string;
  /** True when the target is a Template-P golden .NET Clean base. */
  golden: boolean;
}

export interface AiContextFile {
  path: string;
  content: string;
}

export interface InstallAiContextOptions {
  force?: boolean;
  dryRun?: boolean;
}

export interface InstallAiContextResult {
  stack: AiContextStack;
  /** Files written (or, in dry-run, that would be written). */
  written: string[];
  /** Existing files left untouched because --force was not given. */
  skipped: string[];
  dryRun: boolean;
}

function lines(...content: string[]): string {
  return content.join('\n') + '\n';
}

function frontendLabel(frontend: AiContextFrontend): string | null {
  return frontend === 'vue'
    ? 'Vue 3 + Vite'
    : frontend === 'react'
      ? 'React + Vite'
      : null;
}

function buildAgentsMd(stack: AiContextStack): string {
  const { projectName, frontend, database, packageManager, golden } = stack;
  const pmRun = packageManager === 'npm' ? 'npm run' : packageManager;
  const fe = frontendLabel(frontend);
  const content: string[] = [`# ${projectName} - Agent Guide`, ''];

  if (golden) {
    content.push(
      `Stack: .NET 10 API (clean architecture)${fe ? `, ${fe} frontend` : ''}, EF Core with ${database === 'sqlite' ? 'SQLite' : 'PostgreSQL'}.`,
      '',
      '## Commands',
      '',
      `- Install: \`${packageManager} install\` and \`dotnet restore apps/backend/Backend.sln\``,
      `- Dev (all): \`${pmRun} dev\` - API on http://localhost:5000${fe ? ', frontend on http://localhost:3000' : ''}`,
      `- Build: \`${pmRun} build\` - Test: \`${pmRun} test\` - Lint/format: \`${pmRun} lint\`, \`${pmRun} format:check\``,
      `- Migrate: \`${pmRun} db:migrate\` - Seed: \`${pmRun} db:seed\``,
      `- Docker stack: \`${pmRun} docker:up\` / \`${pmRun} docker:logs\` / \`${pmRun} docker:down\``,
      '',
      'Before finishing any change, run the relevant verification commands',
      `(\`${pmRun} test\`, \`${pmRun} lint\`, \`${pmRun} format:check\`, \`${pmRun} build\`) and`,
      'report the actual output. Do not claim a change works without running them.',
      '',
      '## Architecture boundaries',
      '',
      '- `apps/backend/src/Domain` - entities and domain rules; no dependencies',
      '  on other projects, EF Core, or ASP.NET.',
      '- `apps/backend/src/Application` - use cases, DTOs, interfaces; depends',
      '  on Domain only.',
      '- `apps/backend/src/Infrastructure` - EF Core DbContext and external',
      '  services; per-provider migrations live in',
      '  `apps/backend/src/Infrastructure.Migrations.*`.',
      '- `apps/backend/src/API` - controllers, DI composition root, auth, HTTP',
      '  concerns. Keep business logic out of controllers.',
      '- `apps/backend/tests/API.Tests` - backend tests; add tests for new',
      '  endpoints and business rules here.',
    );
    if (fe) {
      content.push(
        '- `apps/frontend` - Vite SPA on port 3000. Talk to the API through',
        '  `packages/api-client`; do not scatter raw fetch calls with hard-coded',
        '  base URLs through components.',
        '- `packages/api-client` - shared API client and DTO types; keep its',
        '  types in sync with the API contracts.',
      );
    }
    content.push(
      '',
      '## API and auth conventions',
      '',
      '- Health: `GET /api/health`. Auth: `POST /api/v1/auth/register`,',
      '  `POST /api/v1/auth/login`, `GET /api/v1/auth/me` (Bearer token).',
      '  New endpoints require authorization unless explicitly anonymous.',
      '- Passwords are only ever stored hashed. Never log passwords, tokens,',
      '  or connection strings.',
      '- JWT settings come from the environment (`JWT_KEY` >= 32 chars,',
      '  `JWT_ISSUER`, `JWT_AUDIENCE`); CORS origins from',
      '  `CORS_ALLOWED_ORIGINS` (comma-separated).',
      '',
      '## Database and migrations',
      '',
      '- Connection string comes from `CONNECTION_STRING`. Never hard-code',
      '  credentials in code or appsettings.',
      '- Never edit a migration that has been applied anywhere, and never',
      '  hand-edit the model snapshot - regenerate instead. Review generated',
      '  migrations before committing.',
    );
  } else {
    content.push(
      'This project carries a curated AI-context bundle installed by',
      'Template-P (`--ai-context`). Fill in the stack specifics below as the',
      'project evolves; keep this file the single source of truth for agents.',
      '',
      '## Commands',
      '',
      `- Install: \`${packageManager} install\``,
      `- Dev: \`${pmRun} dev\` - Build: \`${pmRun} build\` - Test: \`${pmRun} test\``,
      '- Adjust these to the real scripts in `package.json` if they differ,',
      '  and keep this section in sync when scripts change.',
      '',
      'Before finishing any change, run the relevant verification commands',
      '(tests, lint, typecheck, build) and report the actual output. Do not',
      'claim a change works without running them.',
      '',
      '## Conventions',
      '',
      '- Prefer small, focused changes. Match the existing code style and',
      '  architecture boundaries already present in the repo.',
      '- Add or update tests for behavior changes.',
    );
    if (fe) {
      content.push(
        `- Frontend is ${fe}: keep API access behind one client module; do not`,
        '  scatter raw fetch calls with hard-coded base URLs through components.',
      );
    }
  }

  content.push(
    '',
    '## Agent skills',
    '',
    'Curated task playbooks live in `.agents/skills/` (see',
    '`.agents/README.md`). Read the matching skill before starting that',
    'kind of task: adding an endpoint, adding a page, changing the',
    'database, writing tests, or reviewing a diff.',
    '',
    '## Do not',
    '',
    '- Never commit `.env` or real secrets. `.env.example` holds',
    '  placeholders only; update it when adding an environment variable.',
    '- Never invent dependency versions. Check the registry/manifests and',
    '  pin exact versions for tools fetched with `npx` (see `.mcp.json`).',
    '- Do not run destructive operations (dropping data, force-push,',
    '  deleting branches) without explicit user approval.',
    '- Do not claim tests/builds pass without running them.',
  );

  return lines(...content);
}

function buildClaudeMd(stack: AiContextStack): string {
  return lines(
    `# ${stack.projectName} - Claude Guide`,
    '',
    '@AGENTS.md',
    '',
    'The shared project guide above (AGENTS.md) is the source of truth for',
    'stack, commands, architecture boundaries, and conventions. Read it',
    'before making changes. Task playbooks: `.agents/skills/`.',
    '',
    'Claude-specific notes:',
    '',
    '- Run the verification commands from AGENTS.md before reporting a',
    '  change as done, and show the actual output when something fails.',
    '- Ask before destructive database operations (dropping tables,',
    '  resetting migrations, `docker compose down -v`).',
    '- When adding an environment variable, update `.env.example` and the',
    '  README configuration list together.',
  );
}

function buildCursorRule(stack: AiContextStack): string {
  const fe = frontendLabel(stack.frontend);
  return lines(
    '---',
    `description: ${stack.projectName} project rules`,
    'alwaysApply: true',
    '---',
    '',
    `Read \`AGENTS.md\` at the repo root first - it is the source of truth`,
    'for stack, commands, architecture boundaries, and conventions.',
    'Task playbooks live in `.agents/skills/`.',
    '',
    ...(stack.golden
      ? [
          `- Backend: .NET 10 clean architecture under \`apps/backend\` (API port 5000).`,
          ...(fe ? [`- Frontend: ${fe} under \`apps/frontend\` (port 3000), API access via \`packages/api-client\`.`] : []),
          '- Keep business logic out of controllers; Domain has no dependencies.',
          '- New endpoints require authorization unless explicitly anonymous.',
        ]
      : [
          ...(fe ? [`- Frontend: ${fe}. Keep API access behind one client module.`] : []),
          '- Match existing architecture boundaries and code style.',
        ]),
    '- Never commit `.env` or real secrets; never hard-code credentials.',
    '- Never invent dependency versions; pin exact versions for `npx` tools.',
    '- Run tests/lint/build before claiming a change works.',
  );
}

function buildCopilotInstructions(stack: AiContextStack): string {
  return lines(
    `# ${stack.projectName} - Copilot Instructions`,
    '',
    'Read `AGENTS.md` at the repo root first: it is the source of truth',
    'for stack, commands, architecture boundaries, and conventions.',
    'Task playbooks live in `.agents/skills/`.',
    '',
    '- Prefer small, focused changes; add tests for behavior changes.',
    '- Never commit `.env` or real secrets; never hard-code credentials.',
    '- Never invent dependency versions.',
    '- Verification commands are listed in AGENTS.md; a change is not done',
    '  until they pass.',
  );
}

function buildMcpJson(stack: AiContextStack): string {
  // Hand-formatted to the generated project's Prettier style
  // (printWidth 100): JSON.stringify expands every args array, which
  // fails the generated project's root `format:check` gate on a fresh
  // scaffold. All args arrays fit on one line at that width.
  // Connection string comes from the environment (${DATABASE_URL}),
  // never a literal credential committed to the repo.
  const servers = [
    '    "filesystem": {',
    '      "command": "npx",',
    `      "args": ["-y", "@modelcontextprotocol/server-filesystem@${MCP_SERVER_VERSIONS['@modelcontextprotocol/server-filesystem']}", "./"],`,
    '      "description": "Workspace filesystem access scoped to this project"',
    '    },',
    '    "chrome-devtools": {',
    '      "command": "npx",',
    `      "args": ["-y", "chrome-devtools-mcp@${MCP_SERVER_VERSIONS['chrome-devtools-mcp']}"],`,
    '      "description": "Browser inspection: console, network, DOM (frontend debugging)"',
    stack.database === 'postgresql' ? '    },' : '    }',
  ];
  if (stack.database === 'postgresql') {
    servers.push(
      '    "postgres": {',
      '      "command": "npx",',
      `      "args": ["-y", "@modelcontextprotocol/server-postgres@${MCP_SERVER_VERSIONS['@modelcontextprotocol/server-postgres']}", "\${DATABASE_URL}"],`,
      '      "description": "PostgreSQL schema/query inspection; set DATABASE_URL in your shell"',
      '    }',
    );
  }
  return lines('{', '  "mcpServers": {', ...servers, '  }', '}');
}

interface SkillDef {
  name: string;
  description: string;
  body: (stack: AiContextStack) => string[];
}

const SKILLS: SkillDef[] = [
  {
    name: 'verify-before-done',
    description: 'Run the project verification commands and report real output before claiming a change works.',
    body: (stack) => {
      const pmRun = stack.packageManager === 'npm' ? 'npm run' : stack.packageManager;
      return [
        '1. Identify what changed (files, behavior, contracts).',
        stack.golden
          ? `2. Run \`${pmRun} test\`, \`${pmRun} lint\`, \`${pmRun} format:check\`, \`${pmRun} build\` (or the subset covering the change, and say which).`
          : '2. Run the verification commands listed in AGENTS.md (tests, lint, typecheck, build).',
        '3. If anything fails, fix it or report the exact failure output -',
        '   never summarize a failure as success.',
        '4. For runtime behavior, exercise it: start the app and call the',
        '   endpoint / open the page. A green build is not proof it runs.',
        '5. Report: what changed, what you ran, what passed/failed.',
      ];
    },
  },
  {
    name: 'add-api-endpoint',
    description: 'Add a backend endpoint following the project layering, auth, and testing conventions.',
    body: (stack) =>
      stack.golden
        ? [
            '1. Domain first: entity/rules in `apps/backend/src/Domain` (no EF/ASP.NET refs).',
            '2. Use case + DTOs in `apps/backend/src/Application`; depend on Domain only.',
            '3. Persistence in `apps/backend/src/Infrastructure` behind an Application interface.',
            '4. Thin controller in `apps/backend/src/API`; authorization required by default.',
            '5. Update `packages/api-client` types/client to match the contract.',
            '6. Add tests in `apps/backend/tests/API.Tests`; run the verify skill.',
          ]
        : [
            '1. Follow the existing layering: keep business logic out of controllers/routers.',
            '2. Validate input at the boundary; return consistent error shapes.',
            '3. Authorization required by default; document anonymous endpoints.',
            '4. Update the shared API client/types if the project has one.',
            '5. Add tests for success, validation, and auth-failure paths.',
          ],
  },
  {
    name: 'add-frontend-page',
    description: 'Add a frontend page/route with auth guard, API client usage, and tests.',
    body: (stack) => {
      const fe = frontendLabel(stack.frontend) ?? 'the frontend framework in use';
      return [
        `1. Create the page component (${fe}) following existing page patterns.`,
        '2. Register the route; protected pages go behind the existing auth guard.',
        stack.golden
          ? '3. Call the API only through `packages/api-client`; no hard-coded base URLs.'
          : '3. Call the API only through the shared client module; no hard-coded base URLs.',
        '4. Handle loading, empty, and error states - not just the happy path.',
        '5. Add/extend frontend tests; run the verify skill.',
      ];
    },
  },
  {
    name: 'database-change',
    description: 'Change the database schema safely: migration, review, seed, and rollback awareness.',
    body: (stack) =>
      stack.golden
        ? [
            '1. Change the Domain entity + EF configuration; never hand-edit the snapshot.',
            '2. Generate the migration for the active provider (see README) and',
            '   READ the generated SQL operations before committing.',
            '3. Never edit a migration already applied anywhere; add a new one.',
            '4. Apply locally (`db:migrate`), run seed if affected, run backend tests.',
            '5. Note destructive changes (dropped columns/tables) explicitly for review.',
          ]
        : [
            '1. Change the model/schema through the project ORM/migration tool.',
            '2. Read the generated migration before committing; never edit an',
            '   applied migration - add a new one.',
            '3. Apply locally, run seed/fixtures if affected, run tests.',
            '4. Call out destructive changes explicitly for review.',
          ],
  },
  {
    name: 'write-tests',
    description: 'Write tests that prove behavior: happy path, validation, auth, and regression cases.',
    body: () => [
      '1. Test behavior through public surfaces (HTTP, UI, exported APIs),',
      '   not private implementation details.',
      '2. Cover: happy path, invalid input, unauthorized access, and the',
      '   specific regression being fixed.',
      '3. Use isolated test data (in-memory/SQLite or fixtures); tests must',
      '   not depend on execution order or external services.',
      '4. A test that cannot fail is worthless: assert on status, payload,',
      '   and persisted state, not just "no exception".',
    ],
  },
  {
    name: 'review-diff',
    description: 'Review a diff like a tech lead: correctness, security, contracts, and test evidence.',
    body: () => [
      '1. Read the whole diff before commenting; check contracts (API DTOs,',
      '   env vars, migrations) for breaking changes.',
      '2. Security: auth on new endpoints, secrets not committed/logged,',
      '   input validated, no invented dependency versions.',
      '3. Architecture: layer boundaries respected, no business logic in',
      '   controllers/components, no duplicated logic that should be shared.',
      '4. Evidence: tests exist and were run; build/lint output shown.',
      '5. Report findings by severity with file/line references.',
    ],
  },
];

function buildSkillFile(skill: SkillDef, stack: AiContextStack): string {
  return lines(
    '---',
    `name: ${skill.name}`,
    `description: ${skill.description}`,
    '---',
    '',
    `# ${skill.name}`,
    '',
    ...skill.body(stack),
    '',
    'See `AGENTS.md` for stack, commands, and conventions.',
  );
}

function buildAgentsReadme(): string {
  return lines(
    '# Agent skills',
    '',
    'Curated task playbooks for AI coding agents working in this repo.',
    'Six skills, chosen for the work this project actually does - not a',
    'dump of every available skill:',
    '',
    ...SKILLS.map((s) => `- \`${s.name}\` - ${s.description}`),
    '',
    'Installed by Template-P (`--ai-context` or a golden preset). Refresh',
    'with `npx @thienhn/create-template --ai-context . --force` after',
    'reviewing the diff; edit freely - these files belong to the project.',
  );
}

/** The full curated bundle for a stack. */
export function buildAiContextFiles(stack: AiContextStack): AiContextFile[] {
  return [
    { path: 'AGENTS.md', content: buildAgentsMd(stack) },
    { path: 'CLAUDE.md', content: buildClaudeMd(stack) },
    { path: '.cursor/rules/project.mdc', content: buildCursorRule(stack) },
    { path: '.github/copilot-instructions.md', content: buildCopilotInstructions(stack) },
    { path: '.mcp.json', content: buildMcpJson(stack) },
    { path: '.agents/README.md', content: buildAgentsReadme() },
    ...SKILLS.map((skill) => ({
      path: `.agents/skills/${skill.name}/SKILL.md`,
      content: buildSkillFile(skill, stack),
    })),
  ];
}

/**
 * Bundle minus the guide files, for golden presets whose workspace layer
 * already emits a tailored AGENTS.md/CLAUDE.md.
 */
export function buildAiContextExtraFiles(stack: AiContextStack): AiContextFile[] {
  return buildAiContextFiles(stack).filter(
    (file) => file.path !== 'AGENTS.md' && file.path !== 'CLAUDE.md',
  );
}

function readJsonIfPresent(filePath: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Best-effort stack detection for an existing project directory, so the
 * dropped-in context matches what is actually there. A Template-P
 * golden project is recognized by its template-p.config.json.
 */
export function detectAiContextStack(targetDir: string): AiContextStack {
  const config = readJsonIfPresent(path.join(targetDir, 'template-p.config.json'));
  const rootPackage = readJsonIfPresent(path.join(targetDir, 'package.json'));
  const frontendPackage = readJsonIfPresent(path.join(targetDir, 'apps/frontend/package.json'));

  const depsOf = (pkg: Record<string, unknown> | null): Record<string, unknown> => ({
    ...((pkg?.dependencies as Record<string, unknown>) ?? {}),
    ...((pkg?.devDependencies as Record<string, unknown>) ?? {}),
  });
  const frontendDeps = depsOf(frontendPackage);
  const rootDeps = depsOf(rootPackage);

  let frontend: AiContextFrontend = 'generic';
  const configFrontend = (config?.frontend as Record<string, unknown> | undefined)?.framework;
  if (configFrontend === 'vue' || configFrontend === 'react' || configFrontend === 'none') {
    frontend = configFrontend;
  } else if ('vue' in frontendDeps || 'vue' in rootDeps) {
    frontend = 'vue';
  } else if ('react' in frontendDeps || 'react' in rootDeps) {
    frontend = 'react';
  }

  const configBackend = (config?.backend as Record<string, unknown> | undefined) ?? {};
  const golden =
    configBackend.runtime === 'dotnet' && configBackend.architecture === 'clean';
  const database =
    ((config?.persistence as Record<string, unknown> | undefined)?.database as string) ??
    'generic';
  const packageManager =
    ((config?.project as Record<string, unknown> | undefined)?.packageManager as string) ??
    (fs.existsSync(path.join(targetDir, 'pnpm-lock.yaml'))
      ? 'pnpm'
      : fs.existsSync(path.join(targetDir, 'bun.lockb'))
        ? 'bun'
        : 'npm');
  const projectName =
    ((config?.project as Record<string, unknown> | undefined)?.name as string) ??
    (typeof rootPackage?.name === 'string' ? rootPackage.name : path.basename(path.resolve(targetDir)));

  return { projectName, frontend, database, packageManager, golden };
}

/**
 * Drop the AI-context bundle into an existing project directory.
 *
 * Safety contract: existing files are NEVER overwritten unless
 * `force` is set; skipped files are reported. `dryRun` reports what
 * would happen without writing. The target must be an existing
 * directory and is never followed through a symlink.
 */
export function installAiContext(
  targetDir: string,
  options: InstallAiContextOptions = {},
): InstallAiContextResult {
  const resolved = path.resolve(targetDir);
  if (!fs.existsSync(resolved)) {
    throw new Error(
      `--ai-context target does not exist: ${resolved}. Point it at an existing project directory.`,
    );
  }
  const stat = fs.lstatSync(resolved);
  if (stat.isSymbolicLink()) {
    throw new Error(`--ai-context target is a symbolic link and will not be followed: ${resolved}`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`--ai-context target is not a directory: ${resolved}`);
  }

  const stack = detectAiContextStack(resolved);
  const files = buildAiContextFiles(stack);
  const written: string[] = [];
  const skipped: string[] = [];

  for (const file of files) {
    const fullPath = path.resolve(resolved, file.path);
    const relative = path.relative(resolved, fullPath);
    if (relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
      throw new Error(`AI-context path escapes the target directory: ${file.path}`);
    }
    const exists = fs.existsSync(fullPath);
    if (exists && fs.lstatSync(fullPath).isSymbolicLink()) {
      // Never write through a symlink, even with --force.
      skipped.push(file.path);
      continue;
    }
    if (exists && !options.force) {
      skipped.push(file.path);
      continue;
    }
    written.push(file.path);
    if (!options.dryRun) {
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, file.content, 'utf8');
    }
  }

  return { stack, written, skipped, dryRun: options.dryRun ?? false };
}
