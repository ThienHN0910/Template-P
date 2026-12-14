import type { FileOperation } from '../../operations.js';
import { renderGoldenI18nTs } from './i18n-locale.js';

export function createFile(path: string, content: string): FileOperation {
  return { kind: 'createFile', path, content };
}

export function jsonFile(path: string, data: Record<string, unknown>): FileOperation {
  return createFile(path, JSON.stringify(data, null, 2) + '\n');
}

export function frontendTsconfig(jsx: boolean): string {
  return `{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
${jsx ? '    "jsx": "react-jsx",\n' : ''}    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "verbatimModuleSyntax": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "types": ["vite/client"]
  },
  "include": ["src", "vite.config.ts"]
}
`;
}

const PRETTIER_CONFIG = {
  semi: true,
  singleQuote: true,
  trailingComma: 'all',
  printWidth: 100,
  tabWidth: 2,
  endOfLine: 'lf',
};

const PRETTIER_IGNORE = `dist/
coverage/
.env.example
`;

const ENV_EXAMPLE = `# Leave empty in local development: Vite proxies /api to
# http://localhost:5000 (see vite.config.ts). Set this only when the
# browser must call the backend directly.
VITE_API_BASE_URL=
`;

const VITE_ENV_D_TS = `/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
`;

const VALIDATION_TS = `import { ApiError } from '@project/api-client';

const EMAIL_PATTERN = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;

export function validateEmail(email: string): string | null {
  const value = email.trim();
  if (!value) return 'Email is required.';
  if (!EMAIL_PATTERN.test(value)) return 'Enter a valid email address.';
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) return 'Password is required.';
  if (password.length < 8) return 'Password must be at least 8 characters.';
  return null;
}

export function validateDisplayName(displayName: string): string | null {
  if (!displayName.trim()) return 'Display name is required.';
  return null;
}

export function validateProductName(name: string): string | null {
  if (!name.trim()) return 'Product name is required.';
  return null;
}

export function validateProductDescription(description: string): string | null {
  if (!description.trim()) return 'Product description is required.';
  return null;
}

export function validateProductPrice(price: string): string | null {
  if (!price.trim()) return 'Price is required.';
  const value = Number(price);
  if (!Number.isFinite(value) || value <= 0) {
    return 'Price must be a number greater than zero.';
  }
  return null;
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
`;

const THEME_TS = `export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'template-p.theme';

export function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'light';
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  return saved === 'dark' ? 'dark' : 'light';
}

export function applyTheme(theme: Theme): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme);
  }
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }
}
`;

const STYLES_CSS = `:root {
  --bg: #f4f6f8;
  --surface: #ffffff;
  --text: #17202a;
  --muted: #52616d;
  --border: #d9e1e8;
  --accent: #175cd3;
  --danger: #b42318;
  color-scheme: light;
  font-family:
    Inter,
    system-ui,
    -apple-system,
    'Segoe UI',
    sans-serif;
  color: var(--text);
  background: var(--bg);
}

:root[data-theme='dark'] {
  --bg: #0f172a;
  --surface: #1e293b;
  --text: #f1f5f9;
  --muted: #94a3b8;
  --border: #334155;
  --accent: #60a5fa;
  --danger: #f87171;
  color-scheme: dark;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  color: var(--text);
  background: var(--bg);
}

a {
  color: var(--accent);
}

.app-shell {
  min-height: 100vh;
}

.top-nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1rem 2rem;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
}

.brand {
  color: var(--text);
  font-size: 1.125rem;
  font-weight: 700;
  text-decoration: none;
}

.nav-links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

.page {
  width: min(920px, 100% - 2rem);
  margin: 2rem auto;
}

.card {
  padding: 1.5rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
}

.auth-card {
  width: min(440px, 100%);
  margin: 3rem auto;
}

.form {
  display: grid;
  gap: 1rem;
  margin-top: 1rem;
}

.field {
  display: grid;
  gap: 0.375rem;
}

.field label {
  font-weight: 600;
}

.field input,
.field textarea {
  width: 100%;
  padding: 0.625rem 0.75rem;
  font: inherit;
  color: var(--text);
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.field-error {
  margin: 0;
  color: var(--danger);
  font-size: 0.875rem;
}

.alert {
  padding: 0.75rem 1rem;
  color: #7a271a;
  background: #fef3f2;
  border: 1px solid #fecdca;
  border-radius: 8px;
}

.button {
  padding: 0.5rem 0.9rem;
  font: inherit;
  font-weight: 600;
  color: #ffffff;
  background: #175cd3;
  border: 1px solid #175cd3;
  border-radius: 8px;
  cursor: pointer;
}

.button:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.button-secondary {
  color: var(--text);
  background: transparent;
  border-color: var(--border);
}

.button-danger {
  background: #b42318;
  border-color: #b42318;
}

.dashboard-header,
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.muted {
  color: var(--muted);
}

.product-list {
  display: grid;
  gap: 0.75rem;
  padding: 0;
  list-style: none;
}

.product-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.875rem 1rem;
  border: 1px solid var(--border);
  border-radius: 8px;
}

.product-meta {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.product-thumb {
  width: 48px;
  height: 48px;
  object-fit: cover;
  border-radius: 6px;
}

.product-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.product-price {
  font-weight: 700;
  white-space: nowrap;
}

.section {
  margin-top: 1.5rem;
}

.badge {
  display: inline-block;
  padding: 0.15rem 0.5rem;
  font-size: 0.75rem;
  border: 1px solid var(--border);
  border-radius: 999px;
}

.toast-stack {
  position: fixed;
  right: 1rem;
  bottom: 1rem;
  display: grid;
  gap: 0.5rem;
  z-index: 50;
}

.toast {
  padding: 0.75rem 1rem;
  color: #ffffff;
  background: #0f172a;
  border-radius: 8px;
}
`;

function indexHtml(rootId: string, entry: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Template-P Fullstack App</title>
  </head>
  <body>
    <div id="${rootId}"></div>
    <script type="module" src="${entry}"></script>
  </body>
</html>
`;
}

export function getSharedFrontendOperations(rootId: string, entry: string): FileOperation[] {
  return [
    createFile('apps/frontend/index.html', indexHtml(rootId, entry)),
    jsonFile('apps/frontend/.prettierrc.json', PRETTIER_CONFIG),
    createFile('apps/frontend/.prettierignore', PRETTIER_IGNORE),
    createFile('apps/frontend/.env.example', ENV_EXAMPLE),
    createFile('apps/frontend/src/vite-env.d.ts', VITE_ENV_D_TS),
    createFile('apps/frontend/src/lib/validation.ts', VALIDATION_TS),
    createFile('apps/frontend/src/lib/i18n.ts', renderGoldenI18nTs()),
    createFile('apps/frontend/src/lib/theme.ts', THEME_TS),
    createFile('apps/frontend/src/styles.css', STYLES_CSS),
  ];
}
