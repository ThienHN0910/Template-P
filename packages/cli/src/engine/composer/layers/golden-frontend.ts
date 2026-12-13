import type { FileOperation } from '../operations.js';
import { NPM_VERSIONS } from '../../../versions.js';

/**
 * Golden frontend layer (Phase B).
 *
 * Runs after the minimal react-vite / vue-vite / openapi-client layers and
 * overwrites their output (createFile replaces) with a complete, runnable
 * slice: a typed @project/api-client plus a Vue or React app with routing,
 * auth (register / login / me), a protected dashboard, and product
 * list + create against the golden backend API:
 *
 *   POST /api/v1/auth/register  { email, password, displayName }
 *   POST /api/v1/auth/login     { email, password }
 *   GET  /api/v1/auth/me        Bearer token
 *   GET  /api/v1/products       public
 *   POST /api/v1/products       Bearer token, { name, description, price }
 *
 * The frontend dev server runs on port 3000 and proxies /api to the backend
 * on http://localhost:5000, so VITE_API_BASE_URL defaults to empty (same
 * origin, proxied). A Docker build may set VITE_API_BASE_URL to
 * http://localhost:5000 so the browser calls the backend directly.
 *
 * Generated code deliberately uses string concatenation instead of template
 * literals so this layer needs no nested-template escaping.
 */

function createFile(path: string, content: string): FileOperation {
  return { kind: 'createFile', path, content };
}

function jsonFile(path: string, data: Record<string, unknown>): FileOperation {
  return createFile(path, JSON.stringify(data, null, 2) + '\n');
}

function workspaceDependency(packageManager: string): string {
  return packageManager === 'npm' ? '*' : 'workspace:*';
}

/**
 * Frontend tsconfig as a literal string (not JSON.stringify) so short arrays
 * stay on one line exactly as Prettier formats them; the generated
 * format:check script must pass on a fresh scaffold.
 */
function frontendTsconfig(jsx: boolean): string {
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

// ---------------------------------------------------------------------------
// Shared generated files (identical for Vue and React)
// ---------------------------------------------------------------------------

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
# browser must call the backend directly, for example a Docker build
# with VITE_API_BASE_URL=http://localhost:5000.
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

const STYLES_CSS = `:root {
  color-scheme: light;
  font-family:
    Inter,
    system-ui,
    -apple-system,
    'Segoe UI',
    sans-serif;
  color: #17202a;
  background: #f4f6f8;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
}

a {
  color: #175cd3;
}

.app-shell {
  min-height: 100vh;
}

.top-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1rem 2rem;
  background: #ffffff;
  border-bottom: 1px solid #d9e1e8;
}

.brand {
  color: #17202a;
  font-size: 1.125rem;
  font-weight: 700;
  text-decoration: none;
}

.nav-links {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.page {
  width: min(880px, 100% - 2rem);
  margin: 2rem auto;
}

.card {
  padding: 1.5rem;
  background: #ffffff;
  border: 1px solid #d9e1e8;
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
  border: 1px solid #b8c4cf;
  border-radius: 8px;
}

.field-error {
  margin: 0;
  color: #b42318;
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
  padding: 0.625rem 1rem;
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
  color: #175cd3;
  background: #ffffff;
}

.dashboard-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.muted {
  color: #52616d;
}

.product-list {
  display: grid;
  gap: 0.75rem;
  padding: 0;
  list-style: none;
}

.product-item {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.875rem 1rem;
  border: 1px solid #d9e1e8;
  border-radius: 8px;
}

.product-price {
  font-weight: 700;
  white-space: nowrap;
}

.section {
  margin-top: 2rem;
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

function sharedFrontendOperations(rootId: string, entry: string): FileOperation[] {
  return [
    createFile('apps/frontend/index.html', indexHtml(rootId, entry)),
    jsonFile('apps/frontend/.prettierrc.json', PRETTIER_CONFIG),
    createFile('apps/frontend/.prettierignore', PRETTIER_IGNORE),
    createFile('apps/frontend/.env.example', ENV_EXAMPLE),
    createFile('apps/frontend/src/vite-env.d.ts', VITE_ENV_D_TS),
    createFile('apps/frontend/src/lib/validation.ts', VALIDATION_TS),
    createFile('apps/frontend/src/styles.css', STYLES_CSS),
  ];
}

// ---------------------------------------------------------------------------
// @project/api-client
// ---------------------------------------------------------------------------

const API_CLIENT_MODELS = `export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  createdAtUtc: string;
}

export interface CreateProductRequest {
  name: string;
  description: string;
  price: number;
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  displayName: string;
}

export interface AuthResponse {
  accessToken: string;
  expiresAtUtc: string;
  user: AuthUser;
}
`;

const API_CLIENT_INDEX = `import type {
  AuthResponse,
  AuthUser,
  CreateProductRequest,
  LoginRequest,
  Product,
  RegisterRequest,
} from './models.js';

export type {
  AuthResponse,
  AuthUser,
  CreateProductRequest,
  LoginRequest,
  Product,
  RegisterRequest,
} from './models.js';

export interface ApiClientOptions {
  /**
   * Base URL prepended to every request path. Leave empty (the default) to
   * call the same origin, which the Vite dev server proxies to the backend.
   * Set it when the browser must call the backend directly.
   */
  baseUrl?: string;
  /** Returns the current access token, or null when signed out. */
  getAccessToken?: () => string | null | undefined;
}

/** Error thrown for failed API calls. Status 0 means the API was unreachable. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

function messageFromBody(body: unknown): string | null {
  if (typeof body === 'string' && body.trim()) return body;
  if (!body || typeof body !== 'object') return null;

  const record = body as Record<string, unknown>;
  for (const key of ['message', 'title', 'error']) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value;
  }

  // ASP.NET Core validation responses look like
  // { errors: { Email: ['The Email field is not a valid e-mail address.'] } }.
  const errors = record.errors;
  if (errors && typeof errors === 'object') {
    for (const value of Object.values(errors as Record<string, unknown>)) {
      if (typeof value === 'string' && value.trim()) return value;
      if (Array.isArray(value)) {
        const first = value.find(
          (item): item is string => typeof item === 'string' && item.trim().length > 0,
        );
        if (first) return first;
      }
    }
  }

  return null;
}

export class ApiClient {
  private readonly baseUrl: string;
  private readonly getAccessToken?: () => string | null | undefined;

  constructor(options: ApiClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? '').replace(/\\/+$/, '');
    this.getAccessToken = options.getAccessToken;
  }

  register(request: RegisterRequest): Promise<AuthResponse> {
    return this.request<AuthResponse>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  login(request: LoginRequest): Promise<AuthResponse> {
    return this.request<AuthResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  me(): Promise<AuthUser> {
    return this.request<AuthUser>('/api/v1/auth/me');
  }

  getProducts(): Promise<Product[]> {
    return this.request<Product[]>('/api/v1/products');
  }

  getProduct(id: string): Promise<Product> {
    return this.request<Product>('/api/v1/products/' + encodeURIComponent(id));
  }

  createProduct(request: CreateProductRequest): Promise<Product> {
    return this.request<Product>('/api/v1/products', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    if (init.body) headers.set('Content-Type', 'application/json');
    const token = this.getAccessToken?.();
    if (token) headers.set('Authorization', 'Bearer ' + token);

    let response: Response;
    try {
      response = await fetch(this.baseUrl + path, { ...init, headers });
    } catch {
      throw new ApiError(0, 'Unable to reach the API. Check that the backend is running.');
    }

    const text = await response.text();
    let body: unknown = null;
    if (text) {
      try {
        body = JSON.parse(text) as unknown;
      } catch {
        body = text;
      }
    }

    if (!response.ok) {
      const message =
        messageFromBody(body) ?? 'Request failed with status ' + response.status + '.';
      throw new ApiError(response.status, message);
    }

    return body as T;
  }
}
`;

function apiClientOperations(): FileOperation[] {
  const packageJson = {
    name: '@project/api-client',
    version: '1.0.0',
    private: true,
    type: 'module',
    main: './src/index.ts',
    types: './src/index.ts',
    exports: {
      '.': {
        types: './src/index.ts',
        default: './src/index.ts',
      },
    },
    scripts: {
      build: 'tsc',
      typecheck: 'tsc --noEmit',
    },
    devDependencies: {
      typescript: NPM_VERSIONS.typescript,
    },
  };

  const tsconfig = `{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM"],
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "declaration": true,
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "verbatimModuleSyntax": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true
  },
  "include": ["src"]
}
`;

  return [
    jsonFile('packages/api-client/package.json', packageJson),
    createFile('packages/api-client/tsconfig.json', tsconfig),
    createFile('packages/api-client/src/models.ts', API_CLIENT_MODELS),
    createFile('packages/api-client/src/index.ts', API_CLIENT_INDEX),
  ];
}

// ---------------------------------------------------------------------------
// React frontend
// ---------------------------------------------------------------------------

const REACT_VITE_CONFIG = `import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const apiProxy = {
  '/api': {
    target: 'http://localhost:5000',
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: apiProxy,
  },
  preview: {
    port: 3000,
    proxy: apiProxy,
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
`;

const REACT_ESLINT_CONFIG = `import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['dist', 'coverage'],
  },
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
    },
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
);
`;

const REACT_MAIN_TSX = `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './auth';
import './styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element #root was not found.');

createRoot(rootElement).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
`;

const REACT_AUTH_TSX = `import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { ApiClient, type AuthUser } from '@project/api-client';

export const ACCESS_TOKEN_KEY = 'template-p.access-token';

export function getStoredAccessToken(): string | null {
  return window.localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function setStoredAccessToken(token: string): void {
  window.localStorage.setItem(ACCESS_TOKEN_KEY, token);
}

export function clearStoredAccessToken(): void {
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
}

export const apiClient = new ApiClient({
  baseUrl: import.meta.env.VITE_API_BASE_URL ?? '',
  getAccessToken: getStoredAccessToken,
});

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<AuthUser>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(() => getStoredAccessToken());

  const applySession = useCallback((accessToken: string, nextUser: AuthUser) => {
    setStoredAccessToken(accessToken);
    setToken(accessToken);
    setUser(nextUser);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await apiClient.login({ email, password });
      applySession(response.accessToken, response.user);
    },
    [applySession],
  );

  const register = useCallback(
    async (email: string, password: string, displayName: string) => {
      const response = await apiClient.register({ email, password, displayName });
      applySession(response.accessToken, response.user);
    },
    [applySession],
  );

  const logout = useCallback(() => {
    clearStoredAccessToken();
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const currentUser = await apiClient.me();
    setUser(currentUser);
    return currentUser;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: token !== null,
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, token, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider.');
  return context;
}
`;

const REACT_APP_TSX = `import type { ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children;
}

export default function App() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="app-shell">
      <header className="top-nav">
        <Link className="brand" to={isAuthenticated ? '/dashboard' : '/login'}>
          Template-P
        </Link>
        <nav className="nav-links">
          {isAuthenticated ? (
            <Link to="/dashboard">Dashboard</Link>
          ) : (
            <>
              <Link to="/login">Sign in</Link>
              <Link to="/register">Create account</Link>
            </>
          )}
        </nav>
      </header>
      <main className="page">
        <Routes>
          <Route
            path="/"
            element={<Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />}
          />
          <Route
            path="/login"
            element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <LoginPage />}
          />
          <Route
            path="/register"
            element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <RegisterPage />}
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
`;

const REACT_LOGIN_PAGE = `import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { getErrorMessage, validateEmail, validatePassword } from '../lib/validation';

interface LoginErrors {
  email?: string;
  password?: string;
}

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<LoginErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: LoginErrors = {};
    const emailError = validateEmail(email);
    if (emailError) nextErrors.email = emailError;
    const passwordError = validatePassword(password);
    if (passwordError) nextErrors.password = passwordError;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setServerError(null);
    try {
      await login(email.trim(), password);
      const state = location.state as { from?: { pathname?: string } } | null;
      navigate(state?.from?.pathname ?? '/dashboard', { replace: true });
    } catch (error) {
      setServerError(getErrorMessage(error, 'Sign in failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card auth-card">
      <h1>Sign in</h1>
      <p className="muted">Welcome back. Sign in to manage your products.</p>
      {serverError ? (
        <p className="alert" role="alert">
          {serverError}
        </p>
      ) : null}
      <form className="form" noValidate onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          {errors.email ? <p className="field-error">{errors.email}</p> : null}
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {errors.password ? <p className="field-error">{errors.password}</p> : null}
        </div>
        <button className="button" type="submit" disabled={submitting}>
          {submitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
      <p>
        No account yet? <Link to="/register">Create one</Link>
      </p>
    </section>
  );
}
`;

const REACT_REGISTER_PAGE = `import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import {
  getErrorMessage,
  validateDisplayName,
  validateEmail,
  validatePassword,
} from '../lib/validation';

interface RegisterErrors {
  displayName?: string;
  email?: string;
  password?: string;
}

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: RegisterErrors = {};
    const displayNameError = validateDisplayName(displayName);
    if (displayNameError) nextErrors.displayName = displayNameError;
    const emailError = validateEmail(email);
    if (emailError) nextErrors.email = emailError;
    const passwordError = validatePassword(password);
    if (passwordError) nextErrors.password = passwordError;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setServerError(null);
    try {
      await register(email.trim(), password, displayName.trim());
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setServerError(getErrorMessage(error, 'Registration failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card auth-card">
      <h1>Create account</h1>
      <p className="muted">Register to start adding products.</p>
      {serverError ? (
        <p className="alert" role="alert">
          {serverError}
        </p>
      ) : null}
      <form className="form" noValidate onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="displayName">Display name</label>
          <input
            id="displayName"
            name="displayName"
            type="text"
            autoComplete="name"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />
          {errors.displayName ? <p className="field-error">{errors.displayName}</p> : null}
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          {errors.email ? <p className="field-error">{errors.email}</p> : null}
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {errors.password ? <p className="field-error">{errors.password}</p> : null}
        </div>
        <button className="button" type="submit" disabled={submitting}>
          {submitting ? 'Creating account...' : 'Create account'}
        </button>
      </form>
      <p>
        Already registered? <Link to="/login">Sign in</Link>
      </p>
    </section>
  );
}
`;

const REACT_DASHBOARD_PAGE = `import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError, type Product } from '@project/api-client';
import { apiClient, useAuth } from '../auth';
import {
  getErrorMessage,
  validateProductDescription,
  validateProductName,
  validateProductPrice,
} from '../lib/validation';

interface ProductErrors {
  name?: string;
  description?: string;
  price?: string;
}

export default function DashboardPage() {
  const { user, logout, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [errors, setErrors] = useState<ProductErrors>({});
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const signOut = useCallback(() => {
    logout();
    navigate('/login', { replace: true });
  }, [logout, navigate]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [, loadedProducts] = await Promise.all([refreshUser(), apiClient.getProducts()]);
      setProducts(loadedProducts);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        signOut();
        return;
      }
      setLoadError(getErrorMessage(error, 'Failed to load the dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [refreshUser, signOut]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: ProductErrors = {};
    const nameError = validateProductName(name);
    if (nameError) nextErrors.name = nameError;
    const descriptionError = validateProductDescription(description);
    if (descriptionError) nextErrors.description = descriptionError;
    const priceError = validateProductPrice(price);
    if (priceError) nextErrors.price = priceError;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setCreating(true);
    setCreateError(null);
    try {
      const product = await apiClient.createProduct({
        name: name.trim(),
        description: description.trim(),
        price: Number(price),
      });
      setProducts((current) => [product, ...current]);
      setName('');
      setDescription('');
      setPrice('');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        signOut();
        return;
      }
      setCreateError(getErrorMessage(error, 'Failed to create the product.'));
    } finally {
      setCreating(false);
    }
  }

  return (
    <section className="card">
      <div className="dashboard-header">
        <div>
          <h1>Dashboard</h1>
          {user ? (
            <p className="muted">
              Signed in as {user.displayName} ({user.email}) - {user.role}
            </p>
          ) : (
            <p className="muted">Loading your account...</p>
          )}
        </div>
        <button className="button button-secondary" type="button" onClick={signOut}>
          Sign out
        </button>
      </div>

      <div className="section">
        <h2>Products</h2>
        {loading ? <p>Loading products...</p> : null}
        {!loading && loadError ? (
          <>
            <p className="alert" role="alert">
              {loadError}
            </p>
            <p>
              <button className="button button-secondary" type="button" onClick={() => void load()}>
                Retry
              </button>
            </p>
          </>
        ) : null}
        {!loading && !loadError && products.length === 0 ? (
          <p className="muted">No products yet. Create the first one below.</p>
        ) : null}
        {!loading && products.length > 0 ? (
          <ul className="product-list">
            {products.map((product) => (
              <li className="product-item" key={product.id}>
                <span>
                  <strong>{product.name}</strong>
                  <br />
                  <span className="muted">{product.description}</span>
                </span>
                <span className="product-price">{'$' + product.price.toFixed(2)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="section">
        <h2>Add a product</h2>
        {createError ? (
          <p className="alert" role="alert">
            {createError}
          </p>
        ) : null}
        <form className="form" noValidate onSubmit={handleCreate}>
          <div className="field">
            <label htmlFor="product-name">Name</label>
            <input
              id="product-name"
              name="name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            {errors.name ? <p className="field-error">{errors.name}</p> : null}
          </div>
          <div className="field">
            <label htmlFor="product-description">Description</label>
            <textarea
              id="product-description"
              name="description"
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
            {errors.description ? <p className="field-error">{errors.description}</p> : null}
          </div>
          <div className="field">
            <label htmlFor="product-price">Price</label>
            <input
              id="product-price"
              name="price"
              type="number"
              min="0"
              step="0.01"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
            />
            {errors.price ? <p className="field-error">{errors.price}</p> : null}
          </div>
          <button className="button" type="submit" disabled={creating}>
            {creating ? 'Creating...' : 'Create product'}
          </button>
        </form>
      </div>
    </section>
  );
}
`;

const REACT_APP_TEST = `import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { ACCESS_TOKEN_KEY, AuthProvider } from './auth';

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
  getProducts: vi.fn(),
  createProduct: vi.fn(),
}));

vi.mock('@project/api-client', () => {
  class ApiError extends Error {
    readonly status: number;

    constructor(status: number, message: string) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
    }
  }

  class ApiClient {
    login = mocks.login;
    register = mocks.register;
    me = mocks.me;
    getProducts = mocks.getProducts;
    createProduct = mocks.createProduct;
  }

  return { ApiClient, ApiError };
});

const user = {
  id: 'user-1',
  email: 'ada@example.com',
  displayName: 'Ada Lovelace',
  role: 'Admin',
};

function renderApp(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('App', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
    mocks.login.mockResolvedValue({
      accessToken: 'test-token',
      expiresAtUtc: '2099-01-01T00:00:00Z',
      user,
    });
    mocks.me.mockResolvedValue(user);
    mocks.getProducts.mockResolvedValue([]);
    mocks.createProduct.mockResolvedValue({
      id: 'product-1',
      name: 'Keyboard',
      description: 'A mechanical keyboard',
      price: 49.5,
      createdAtUtc: '2026-01-01T00:00:00Z',
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('redirects signed-out visitors to sign in and validates the form', async () => {
    renderApp('/dashboard');

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Email is required.')).toBeTruthy();
    expect(screen.getByText('Password is required.')).toBeTruthy();
    expect(mocks.login).not.toHaveBeenCalled();
  });

  it('signs in, stores the token, and creates a product', async () => {
    renderApp('/login');

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'ada@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeTruthy();
    expect(window.localStorage.getItem(ACCESS_TOKEN_KEY)).toBe('test-token');
    expect(await screen.findByText('No products yet. Create the first one below.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Keyboard' } });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'A mechanical keyboard' },
    });
    fireEvent.change(screen.getByLabelText('Price'), { target: { value: '49.50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create product' }));

    expect(await screen.findByText('Keyboard')).toBeTruthy();
    expect(mocks.createProduct).toHaveBeenCalledWith({
      name: 'Keyboard',
      description: 'A mechanical keyboard',
      price: 49.5,
    });
  });
});
`;

function reactOperations(packageManager: string): FileOperation[] {
  const packageJson = {
    name: '@project/frontend',
    version: '1.0.0',
    private: true,
    type: 'module',
    scripts: {
      dev: 'vite',
      build: 'tsc --noEmit && vite build',
      preview: 'vite preview',
      test: 'vitest run',
      lint: 'eslint .',
      format: 'prettier --write .',
      'format:check': 'prettier --check .',
    },
    dependencies: {
      '@project/api-client': workspaceDependency(packageManager),
      react: NPM_VERSIONS.react,
      'react-dom': NPM_VERSIONS['react-dom'],
      'react-router-dom': NPM_VERSIONS['react-router-dom'],
    },
    devDependencies: {
      '@testing-library/react': NPM_VERSIONS['@testing-library/react'],
      '@types/react': NPM_VERSIONS['@types/react'],
      '@types/react-dom': NPM_VERSIONS['@types/react-dom'],
      '@vitejs/plugin-react': NPM_VERSIONS['@vitejs/plugin-react'],
      eslint: NPM_VERSIONS.eslint,
      'eslint-plugin-react-hooks': NPM_VERSIONS['eslint-plugin-react-hooks'],
      jsdom: NPM_VERSIONS.jsdom,
      prettier: NPM_VERSIONS.prettier,
      tailwindcss: NPM_VERSIONS.tailwindcss,
      typescript: NPM_VERSIONS['typescript-6'],
      'typescript-eslint': NPM_VERSIONS['typescript-eslint'],
      vite: NPM_VERSIONS.vite,
      vitest: NPM_VERSIONS.vitest,
    },
  };

  return [
    jsonFile('apps/frontend/package.json', packageJson),
    createFile('apps/frontend/vite.config.ts', REACT_VITE_CONFIG),
    createFile('apps/frontend/tsconfig.json', frontendTsconfig(true)),
    createFile('apps/frontend/eslint.config.js', REACT_ESLINT_CONFIG),
    ...sharedFrontendOperations('root', '/src/main.tsx'),
    createFile('apps/frontend/src/main.tsx', REACT_MAIN_TSX),
    createFile('apps/frontend/src/App.tsx', REACT_APP_TSX),
    createFile('apps/frontend/src/auth.tsx', REACT_AUTH_TSX),
    createFile('apps/frontend/src/pages/LoginPage.tsx', REACT_LOGIN_PAGE),
    createFile('apps/frontend/src/pages/RegisterPage.tsx', REACT_REGISTER_PAGE),
    createFile('apps/frontend/src/pages/DashboardPage.tsx', REACT_DASHBOARD_PAGE),
    createFile('apps/frontend/src/App.test.tsx', REACT_APP_TEST),
  ];
}

// ---------------------------------------------------------------------------
// Vue frontend
// ---------------------------------------------------------------------------

const VUE_VITE_CONFIG = `import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

const apiProxy = {
  '/api': {
    target: 'http://localhost:5000',
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 3000,
    proxy: apiProxy,
  },
  preview: {
    port: 3000,
    proxy: apiProxy,
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
});
`;

const VUE_ESLINT_CONFIG = `import pluginVue from 'eslint-plugin-vue';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['dist', 'coverage'],
  },
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/essential'],
  {
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
        sourceType: 'module',
        extraFileExtensions: ['.vue'],
      },
    },
    rules: {
      'vue/multi-word-component-names': 'off',
    },
  },
);
`;

const VUE_MAIN_TS = `import { createApp } from 'vue';
import App from './App.vue';
import { pinia } from './stores/pinia';
import { router } from './router';
import './styles.css';

createApp(App).use(pinia).use(router).mount('#app');
`;

const VUE_PINIA_TS = `import { createPinia } from 'pinia';

export const pinia = createPinia();
`;

const VUE_AUTH_STORAGE_TS = `export const ACCESS_TOKEN_KEY = 'template-p.access-token';

export function getStoredAccessToken(): string | null {
  return window.localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function setStoredAccessToken(token: string): void {
  window.localStorage.setItem(ACCESS_TOKEN_KEY, token);
}

export function clearStoredAccessToken(): void {
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
}
`;

const VUE_API_CLIENT_TS = `import { ApiClient } from '@project/api-client';
import { getStoredAccessToken } from './auth-storage';

export const apiClient = new ApiClient({
  baseUrl: import.meta.env.VITE_API_BASE_URL ?? '',
  getAccessToken: getStoredAccessToken,
});
`;

const VUE_AUTH_STORE_TS = `import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import type { AuthUser } from '@project/api-client';
import { apiClient } from '../lib/api-client';
import {
  clearStoredAccessToken,
  getStoredAccessToken,
  setStoredAccessToken,
} from '../lib/auth-storage';

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null);
  const token = ref<string | null>(getStoredAccessToken());
  const isAuthenticated = computed(() => token.value !== null);

  function applySession(accessToken: string, nextUser: AuthUser) {
    setStoredAccessToken(accessToken);
    token.value = accessToken;
    user.value = nextUser;
  }

  async function login(email: string, password: string): Promise<void> {
    const response = await apiClient.login({ email, password });
    applySession(response.accessToken, response.user);
  }

  async function register(email: string, password: string, displayName: string): Promise<void> {
    const response = await apiClient.register({ email, password, displayName });
    applySession(response.accessToken, response.user);
  }

  function logout() {
    clearStoredAccessToken();
    token.value = null;
    user.value = null;
  }

  async function refreshUser(): Promise<AuthUser> {
    const currentUser = await apiClient.me();
    user.value = currentUser;
    return currentUser;
  }

  return {
    user,
    token,
    isAuthenticated,
    login,
    register,
    logout,
    refreshUser,
  };
});
`;

const VUE_ROUTER_TS = `import { createRouter, createWebHistory } from 'vue-router';
import { pinia } from './stores/pinia';
import { useAuthStore } from './stores/auth';
import DashboardView from './views/DashboardView.vue';
import LoginView from './views/LoginView.vue';
import RegisterView from './views/RegisterView.vue';

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean;
  }
}

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/dashboard' },
    { path: '/login', name: 'login', component: LoginView },
    { path: '/register', name: 'register', component: RegisterView },
    {
      path: '/dashboard',
      name: 'dashboard',
      component: DashboardView,
      meta: { requiresAuth: true },
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});

router.beforeEach((to) => {
  const auth = useAuthStore(pinia);

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }

  if ((to.name === 'login' || to.name === 'register') && auth.isAuthenticated) {
    return { name: 'dashboard' };
  }

  return true;
});
`;

const VUE_APP_VUE = `<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router';
import { useAuthStore } from './stores/auth';

const auth = useAuthStore();
</script>

<template>
  <div class="app-shell">
    <header class="top-nav">
      <RouterLink class="brand" :to="auth.isAuthenticated ? '/dashboard' : '/login'">
        Template-P
      </RouterLink>
      <nav class="nav-links">
        <RouterLink v-if="auth.isAuthenticated" to="/dashboard">Dashboard</RouterLink>
        <template v-else>
          <RouterLink to="/login">Sign in</RouterLink>
          <RouterLink to="/register">Create account</RouterLink>
        </template>
      </nav>
    </header>
    <main class="page">
      <RouterView />
    </main>
  </div>
</template>
`;

const VUE_LOGIN_VIEW = `<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { getErrorMessage, validateEmail, validatePassword } from '../lib/validation';
import { useAuthStore } from '../stores/auth';

interface LoginErrors {
  email?: string;
  password?: string;
}

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const email = ref('');
const password = ref('');
const errors = ref<LoginErrors>({});
const serverError = ref<string | null>(null);
const submitting = ref(false);

async function handleSubmit() {
  const nextErrors: LoginErrors = {};
  const emailError = validateEmail(email.value);
  if (emailError) nextErrors.email = emailError;
  const passwordError = validatePassword(password.value);
  if (passwordError) nextErrors.password = passwordError;
  errors.value = nextErrors;
  if (Object.keys(nextErrors).length > 0) return;

  submitting.value = true;
  serverError.value = null;
  try {
    await auth.login(email.value.trim(), password.value);
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/dashboard';
    await router.push(redirect);
  } catch (error) {
    serverError.value = getErrorMessage(error, 'Sign in failed. Please try again.');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <section class="card auth-card">
    <h1>Sign in</h1>
    <p class="muted">Welcome back. Sign in to manage your products.</p>
    <p v-if="serverError" class="alert" role="alert">{{ serverError }}</p>
    <form class="form" novalidate @submit.prevent="handleSubmit">
      <div class="field">
        <label for="email">Email</label>
        <input id="email" v-model="email" name="email" type="email" autocomplete="email" />
        <p v-if="errors.email" class="field-error">{{ errors.email }}</p>
      </div>
      <div class="field">
        <label for="password">Password</label>
        <input
          id="password"
          v-model="password"
          name="password"
          type="password"
          autocomplete="current-password"
        />
        <p v-if="errors.password" class="field-error">{{ errors.password }}</p>
      </div>
      <button class="button" type="submit" :disabled="submitting">
        {{ submitting ? 'Signing in...' : 'Sign in' }}
      </button>
    </form>
    <p>No account yet? <RouterLink to="/register">Create one</RouterLink></p>
  </section>
</template>
`;

const VUE_REGISTER_VIEW = `<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import {
  getErrorMessage,
  validateDisplayName,
  validateEmail,
  validatePassword,
} from '../lib/validation';
import { useAuthStore } from '../stores/auth';

interface RegisterErrors {
  displayName?: string;
  email?: string;
  password?: string;
}

const auth = useAuthStore();
const router = useRouter();
const displayName = ref('');
const email = ref('');
const password = ref('');
const errors = ref<RegisterErrors>({});
const serverError = ref<string | null>(null);
const submitting = ref(false);

async function handleSubmit() {
  const nextErrors: RegisterErrors = {};
  const displayNameError = validateDisplayName(displayName.value);
  if (displayNameError) nextErrors.displayName = displayNameError;
  const emailError = validateEmail(email.value);
  if (emailError) nextErrors.email = emailError;
  const passwordError = validatePassword(password.value);
  if (passwordError) nextErrors.password = passwordError;
  errors.value = nextErrors;
  if (Object.keys(nextErrors).length > 0) return;

  submitting.value = true;
  serverError.value = null;
  try {
    await auth.register(email.value.trim(), password.value, displayName.value.trim());
    await router.push('/dashboard');
  } catch (error) {
    serverError.value = getErrorMessage(error, 'Registration failed. Please try again.');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <section class="card auth-card">
    <h1>Create account</h1>
    <p class="muted">Register to start adding products.</p>
    <p v-if="serverError" class="alert" role="alert">{{ serverError }}</p>
    <form class="form" novalidate @submit.prevent="handleSubmit">
      <div class="field">
        <label for="displayName">Display name</label>
        <input
          id="displayName"
          v-model="displayName"
          name="displayName"
          type="text"
          autocomplete="name"
        />
        <p v-if="errors.displayName" class="field-error">{{ errors.displayName }}</p>
      </div>
      <div class="field">
        <label for="email">Email</label>
        <input id="email" v-model="email" name="email" type="email" autocomplete="email" />
        <p v-if="errors.email" class="field-error">{{ errors.email }}</p>
      </div>
      <div class="field">
        <label for="password">Password</label>
        <input
          id="password"
          v-model="password"
          name="password"
          type="password"
          autocomplete="new-password"
        />
        <p v-if="errors.password" class="field-error">{{ errors.password }}</p>
      </div>
      <button class="button" type="submit" :disabled="submitting">
        {{ submitting ? 'Creating account...' : 'Create account' }}
      </button>
    </form>
    <p>Already registered? <RouterLink to="/login">Sign in</RouterLink></p>
  </section>
</template>
`;

const VUE_DASHBOARD_VIEW = `<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ApiError, type Product } from '@project/api-client';
import { apiClient } from '../lib/api-client';
import {
  getErrorMessage,
  validateProductDescription,
  validateProductName,
  validateProductPrice,
} from '../lib/validation';
import { useAuthStore } from '../stores/auth';

interface ProductErrors {
  name?: string;
  description?: string;
  price?: string;
}

const auth = useAuthStore();
const router = useRouter();
const products = ref<Product[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);
const name = ref('');
const description = ref('');
const price = ref('');
const errors = ref<ProductErrors>({});
const createError = ref<string | null>(null);
const creating = ref(false);

async function signOut() {
  auth.logout();
  await router.push('/login');
}

async function load() {
  loading.value = true;
  loadError.value = null;
  try {
    const [, loadedProducts] = await Promise.all([auth.refreshUser(), apiClient.getProducts()]);
    products.value = loadedProducts;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      await signOut();
      return;
    }
    loadError.value = getErrorMessage(error, 'Failed to load the dashboard.');
  } finally {
    loading.value = false;
  }
}

async function handleCreate() {
  const nextErrors: ProductErrors = {};
  const nameError = validateProductName(name.value);
  if (nameError) nextErrors.name = nameError;
  const descriptionError = validateProductDescription(description.value);
  if (descriptionError) nextErrors.description = descriptionError;
  const priceError = validateProductPrice(price.value);
  if (priceError) nextErrors.price = priceError;
  errors.value = nextErrors;
  if (Object.keys(nextErrors).length > 0) return;

  creating.value = true;
  createError.value = null;
  try {
    const product = await apiClient.createProduct({
      name: name.value.trim(),
      description: description.value.trim(),
      price: Number(price.value),
    });
    products.value = [product, ...products.value];
    name.value = '';
    description.value = '';
    price.value = '';
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      await signOut();
      return;
    }
    createError.value = getErrorMessage(error, 'Failed to create the product.');
  } finally {
    creating.value = false;
  }
}

onMounted(() => {
  void load();
});
</script>

<template>
  <section class="card">
    <div class="dashboard-header">
      <div>
        <h1>Dashboard</h1>
        <p v-if="auth.user" class="muted">
          Signed in as {{ auth.user.displayName }} ({{ auth.user.email }}) - {{ auth.user.role }}
        </p>
        <p v-else class="muted">Loading your account...</p>
      </div>
      <button class="button button-secondary" type="button" @click="signOut">Sign out</button>
    </div>

    <div class="section">
      <h2>Products</h2>
      <p v-if="loading">Loading products...</p>
      <template v-else-if="loadError">
        <p class="alert" role="alert">{{ loadError }}</p>
        <p>
          <button class="button button-secondary" type="button" @click="load">Retry</button>
        </p>
      </template>
      <p v-else-if="products.length === 0" class="muted">
        No products yet. Create the first one below.
      </p>
      <ul v-else class="product-list">
        <li v-for="product in products" :key="product.id" class="product-item">
          <span>
            <strong>{{ product.name }}</strong>
            <br />
            <span class="muted">{{ product.description }}</span>
          </span>
          <span class="product-price">{{ '$' + product.price.toFixed(2) }}</span>
        </li>
      </ul>
    </div>

    <div class="section">
      <h2>Add a product</h2>
      <p v-if="createError" class="alert" role="alert">{{ createError }}</p>
      <form class="form" novalidate @submit.prevent="handleCreate">
        <div class="field">
          <label for="product-name">Name</label>
          <input id="product-name" v-model="name" name="name" type="text" />
          <p v-if="errors.name" class="field-error">{{ errors.name }}</p>
        </div>
        <div class="field">
          <label for="product-description">Description</label>
          <textarea
            id="product-description"
            v-model="description"
            name="description"
            rows="3"
          ></textarea>
          <p v-if="errors.description" class="field-error">{{ errors.description }}</p>
        </div>
        <div class="field">
          <label for="product-price">Price</label>
          <input
            id="product-price"
            v-model="price"
            name="price"
            type="number"
            min="0"
            step="0.01"
          />
          <p v-if="errors.price" class="field-error">{{ errors.price }}</p>
        </div>
        <button class="button" type="submit" :disabled="creating">
          {{ creating ? 'Creating...' : 'Create product' }}
        </button>
      </form>
    </div>
  </section>
</template>
`;

const VUE_AUTH_TEST = `import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@project/api-client';
import { ACCESS_TOKEN_KEY } from '../lib/auth-storage';
import { useAuthStore } from './auth';

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
  getProducts: vi.fn(),
  createProduct: vi.fn(),
}));

vi.mock('@project/api-client', () => {
  class MockApiError extends Error {
    readonly status: number;

    constructor(status: number, message: string) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
    }
  }

  class ApiClient {
    login = mocks.login;
    register = mocks.register;
    me = mocks.me;
    getProducts = mocks.getProducts;
    createProduct = mocks.createProduct;
  }

  return { ApiClient, ApiError: MockApiError };
});

const user = {
  id: 'user-1',
  email: 'ada@example.com',
  displayName: 'Ada Lovelace',
  role: 'Admin',
};

describe('auth store', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
    setActivePinia(createPinia());
    mocks.login.mockResolvedValue({
      accessToken: 'test-token',
      expiresAtUtc: '2099-01-01T00:00:00Z',
      user,
    });
    mocks.me.mockResolvedValue(user);
  });

  it('stores the token and user on login, then clears both on logout', async () => {
    const auth = useAuthStore();
    expect(auth.isAuthenticated).toBe(false);

    await auth.login('ada@example.com', 'password123');

    expect(mocks.login).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'password123',
    });
    expect(auth.isAuthenticated).toBe(true);
    expect(auth.user).toEqual(user);
    expect(window.localStorage.getItem(ACCESS_TOKEN_KEY)).toBe('test-token');

    auth.logout();

    expect(auth.isAuthenticated).toBe(false);
    expect(auth.user).toBeNull();
    expect(window.localStorage.getItem(ACCESS_TOKEN_KEY)).toBeNull();
  });

  it('refreshes the current user from the API', async () => {
    const auth = useAuthStore();

    await expect(auth.refreshUser()).resolves.toEqual(user);
    expect(auth.user).toEqual(user);
  });

  it('keeps the session empty when login fails', async () => {
    mocks.login.mockRejectedValueOnce(new ApiError(401, 'Invalid email or password.'));
    const auth = useAuthStore();

    await expect(auth.login('ada@example.com', 'wrong-password')).rejects.toMatchObject({
      status: 401,
    });
    expect(auth.isAuthenticated).toBe(false);
    expect(window.localStorage.getItem(ACCESS_TOKEN_KEY)).toBeNull();
  });
});
`;

function vueOperations(packageManager: string): FileOperation[] {
  const packageJson = {
    name: '@project/frontend',
    version: '1.0.0',
    private: true,
    type: 'module',
    scripts: {
      dev: 'vite',
      build: 'vue-tsc --noEmit && vite build',
      preview: 'vite preview',
      test: 'vitest run',
      lint: 'eslint .',
      format: 'prettier --write .',
      'format:check': 'prettier --check .',
    },
    dependencies: {
      '@project/api-client': workspaceDependency(packageManager),
      pinia: NPM_VERSIONS.pinia,
      vue: NPM_VERSIONS.vue,
      'vue-router': NPM_VERSIONS['vue-router'],
    },
    devDependencies: {
      '@vitejs/plugin-vue': NPM_VERSIONS['@vitejs/plugin-vue'],
      '@vue/test-utils': NPM_VERSIONS['@vue/test-utils'],
      eslint: NPM_VERSIONS.eslint,
      'eslint-plugin-vue': NPM_VERSIONS['eslint-plugin-vue'],
      jsdom: NPM_VERSIONS.jsdom,
      prettier: NPM_VERSIONS.prettier,
      typescript: NPM_VERSIONS['typescript-6'],
      'typescript-eslint': NPM_VERSIONS['typescript-eslint'],
      vite: NPM_VERSIONS.vite,
      vitest: NPM_VERSIONS.vitest,
      'vue-eslint-parser': NPM_VERSIONS['vue-eslint-parser'],
      'vue-tsc': NPM_VERSIONS['vue-tsc'],
    },
  };

  return [
    jsonFile('apps/frontend/package.json', packageJson),
    createFile('apps/frontend/vite.config.ts', VUE_VITE_CONFIG),
    createFile('apps/frontend/tsconfig.json', frontendTsconfig(false)),
    createFile('apps/frontend/eslint.config.js', VUE_ESLINT_CONFIG),
    ...sharedFrontendOperations('app', '/src/main.ts'),
    createFile('apps/frontend/src/main.ts', VUE_MAIN_TS),
    createFile('apps/frontend/src/App.vue', VUE_APP_VUE),
    createFile('apps/frontend/src/router.ts', VUE_ROUTER_TS),
    createFile('apps/frontend/src/lib/auth-storage.ts', VUE_AUTH_STORAGE_TS),
    createFile('apps/frontend/src/lib/api-client.ts', VUE_API_CLIENT_TS),
    createFile('apps/frontend/src/stores/pinia.ts', VUE_PINIA_TS),
    createFile('apps/frontend/src/stores/auth.ts', VUE_AUTH_STORE_TS),
    createFile('apps/frontend/src/views/LoginView.vue', VUE_LOGIN_VIEW),
    createFile('apps/frontend/src/views/RegisterView.vue', VUE_REGISTER_VIEW),
    createFile('apps/frontend/src/views/DashboardView.vue', VUE_DASHBOARD_VIEW),
    createFile('apps/frontend/src/stores/auth.test.ts', VUE_AUTH_TEST),
  ];
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

export function getGoldenFrontendOperations(
  frontend: 'vue' | 'react',
  packageManager: string,
): FileOperation[] {
  return [
    ...apiClientOperations(),
    ...(frontend === 'react' ? reactOperations(packageManager) : vueOperations(packageManager)),
  ];
}
