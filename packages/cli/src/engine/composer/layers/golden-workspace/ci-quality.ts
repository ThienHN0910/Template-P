import type { QualityGateConfig } from '../../../configuration/schema.js';

const BACKEND_SOLUTION = 'apps/backend/Backend.sln';

function lines(...content: string[]): string {
  return content.join('\n') + '\n';
}

export function buildQualityGateScript(qualityGate: QualityGateConfig): string {
  return lines(
    "import fs from 'node:fs';",
    "import path from 'node:path';",
    '',
    `let maxFileLines = ${qualityGate.maxFileLines};`,
    `let maxFnLines = ${qualityGate.maxFnLines};`,
    '',
    "const configPath = path.resolve('template-p.config.json');",
    'if (fs.existsSync(configPath)) {',
    "  const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));",
    '  if (parsed?.qualityGate?.maxFileLines) maxFileLines = Number(parsed.qualityGate.maxFileLines);',
    '  if (parsed?.qualityGate?.maxFnLines) maxFnLines = Number(parsed.qualityGate.maxFnLines);',
    '}',
    '',
    'const IGNORED_DIRS = new Set([',
    "  'node_modules',",
    "  'dist',",
    "  'build',",
    "  'bin',",
    "  'obj',",
    "  'coverage',",
    "  'Migrations',",
    "  'tests',",
    ']);',
    "const SOURCE_EXTS = new Set(['.ts', '.tsx', '.vue', '.cs']);",
    'const FN_RE =',
    '  /(?:function\\s+([A-Za-z0-9_]+)|(?:async|public|private|protected|internal)\\s+[A-Za-z0-9_<>\\[\\],.?\\s]+\\s+([A-Za-z0-9_]+)\\s*\\()/;',
    '',
    'function collectSourceFiles(dir, out = []) {',
    '  if (!fs.existsSync(dir)) return out;',
    '  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {',
    '    if (IGNORED_DIRS.has(entry.name)) continue;',
    '    const fullPath = path.join(dir, entry.name);',
    '    if (entry.isDirectory()) collectSourceFiles(fullPath, out);',
    '    else if (',
    '      SOURCE_EXTS.has(path.extname(entry.name)) &&',
    '      !/\\.(test|spec|Designer|g)\\./.test(entry.name)',
    '    )',
    '      out.push(fullPath);',
    '  }',
    '  return out;',
    '}',
    '',
    'function isCodeLine(line) {',
    '  const trimmed = line.trim();',
    '  return (',
    '    trimmed.length > 0 &&',
    "    !trimmed.startsWith('//') &&",
    "    !trimmed.startsWith('/*') &&",
    "    !trimmed.startsWith('*')",
    '  );',
    '}',
    '',
    'function checkFile(filePath, failures) {',
    "  const raw = fs.readFileSync(filePath, 'utf8').split(/\\r?\\n/);",
    '  const codeCount = raw.filter(isCodeLine).length;',
    '  if (codeCount > maxFileLines) {',
    '    failures.push(`${filePath}: ${codeCount} code lines exceeds max-file-lines (${maxFileLines})`);',
    '  }',
    '  let depth = 0;',
    '  let blockStart = -1;',
    "  let blockName = '';",
    '  for (let i = 0; i < raw.length; i += 1) {',
    '    const line = raw[i];',
    '    const fnMatch = line.match(FN_RE);',
    "    const opens = (line.match(/\\{/g) || []).length;",
    "    const closes = (line.match(/\\}/g) || []).length;",
    '    if (blockStart === -1 && fnMatch && opens > 0 && depth <= 2) {',
    '      blockStart = i;',
    "      blockName = fnMatch[1] || fnMatch[2] || 'anonymous';",
    '    }',
    '    depth += opens - closes;',
    '    if (blockStart !== -1 && depth <= 1 && closes > 0) {',
    '      const length = raw.slice(blockStart, i + 1).filter(isCodeLine).length;',
    '      if (length > maxFnLines) {',
    '        failures.push(',
    '          `${filePath}:${blockStart + 1} (${blockName}): ${length} lines exceeds max-fn-lines (${maxFnLines})`,',
    '        );',
    '      }',
    '      blockStart = -1;',
    '    }',
    '  }',
    '}',
    '',
    'const failures = [];',
    "for (const root of ['apps', 'packages']) {",
    '  for (const filePath of collectSourceFiles(root)) checkFile(filePath, failures);',
    '}',
    '',
    'if (failures.length > 0) {',
    "  console.error('Quality gate check failed:');",
    '  for (const item of failures) console.error(` - ${item}`);',
    '  process.exit(1);',
    '}',
    'console.log(`Quality gate passed (max-file-lines=${maxFileLines}, max-fn-lines=${maxFnLines}).`);',
  );
}

export interface CiTemplateOptions {
  isNpm: boolean;
  hasFrontend: boolean;
}

export function buildGithubCi({ isNpm, hasFrontend }: CiTemplateOptions): string {
  const pmRun = isNpm ? 'npm run' : 'pnpm';
  const content: string[] = [
    'name: CI',
    '',
    'on:',
    '  push:',
    '  pull_request:',
    '',
    'permissions:',
    '  contents: read',
    '',
    'concurrency:',
    '  group: ${{ github.workflow }}-${{ github.ref }}',
    '  cancel-in-progress: true',
    '',
    'jobs:',
    '  backend:',
    '    name: Backend (.NET)',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 15',
    '    env:',
    '      DOTNET_NOLOGO: "true"',
    '      DOTNET_CLI_TELEMETRY_OPTOUT: "true"',
    '    steps:',
    '      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1',
    '      - uses: actions/setup-dotnet@0f4a354dd5547a28c70b7853dbd95d5b67886e73 # v6.1.0',
    '        with:',
    '          dotnet-version: 10.0.x',
    `      - run: dotnet restore ${BACKEND_SOLUTION}`,
    `      - run: dotnet build ${BACKEND_SOLUTION} --configuration Release --no-restore`,
    `      - run: dotnet test ${BACKEND_SOLUTION} --configuration Release --no-build`,
    '',
    '  quality-gate:',
    '    name: Quality Gate',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 5',
    '    steps:',
    '      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1',
    '      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0',
    '        with:',
    '          node-version: 22',
    '      - run: node ./scripts/check-quality-gates.mjs',
  ];

  if (hasFrontend) {
    content.push(
      '',
      '  frontend:',
      '    name: Frontend',
      '    runs-on: ubuntu-latest',
      '    timeout-minutes: 15',
      '    steps:',
      '      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1',
    );
    if (!isNpm) {
      content.push(
        '      # Version comes from the packageManager field in package.json.',
        '      - uses: pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1',
      );
    }
    content.push(
      '      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0',
      '        with:',
      '          node-version: 22',
      `          cache: ${isNpm ? 'npm' : 'pnpm'}`,
      isNpm ? '      - run: npm install --no-audit --no-fund' : '      - run: pnpm install --no-frozen-lockfile',
      `      - run: ${pmRun} lint`,
      `      - run: ${pmRun} format:check`,
      `      - run: ${pmRun} quality:check`,
      `      - run: ${pmRun} test:frontend`,
      `      - run: ${pmRun} build:frontend`,
    );
  }

  return lines(...content);
}

export function buildGitlabCi({ isNpm, hasFrontend }: CiTemplateOptions): string {
  const pmRun = isNpm ? 'npm run' : 'pnpm';
  const content: string[] = [
    'stages:',
    '  - verify',
    '',
    'backend:',
    '  stage: verify',
    '  image: mcr.microsoft.com/dotnet/sdk:10.0',
    '  variables:',
    '    DOTNET_NOLOGO: "true"',
    '    DOTNET_CLI_TELEMETRY_OPTOUT: "true"',
    '  script:',
    `    - dotnet restore ${BACKEND_SOLUTION}`,
    `    - dotnet build ${BACKEND_SOLUTION} --configuration Release --no-restore`,
    `    - dotnet test ${BACKEND_SOLUTION} --configuration Release --no-build`,
    '',
    'quality-gate:',
    '  stage: verify',
    '  image: node:22-alpine',
    '  script:',
    `    - ${pmRun === 'npm run' ? 'npm run quality:check' : 'node ./scripts/check-quality-gates.mjs'}`,
  ];

  if (hasFrontend) {
    content.push(
      '',
      'frontend:',
      '  stage: verify',
      '  image: node:22-alpine',
      '  before_script:',
      ...(isNpm
        ? ['    - npm install --no-audit --no-fund']
        : ['    - corepack enable', '    - pnpm install --no-frozen-lockfile']),
      '  script:',
      `    - ${pmRun} lint`,
      `    - ${pmRun} format:check`,
      `    - ${pmRun} quality:check`,
      `    - ${pmRun} test:frontend`,
      `    - ${pmRun} build:frontend`,
    );
  }

  return lines(...content);
}
