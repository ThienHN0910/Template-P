import type { FileOperation } from '../../operations.js';
import { NPM_VERSIONS } from '../../../../versions.js';
import { workspaceDependency } from './api-client.js';
import { createFile, frontendTsconfig, getSharedFrontendOperations, jsonFile } from './shared.js';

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

export function buildReactEslintConfig(maxFileLines = 350, maxFnLines = 60): string {
  return `import reactHooks from 'eslint-plugin-react-hooks';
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
      'max-lines': ['error', { max: ${maxFileLines}, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: ${maxFnLines}, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ['**/*.test.{ts,tsx}'],
    rules: {
      'max-lines-per-function': 'off',
    },
  },
);
`;
}

const REACT_MAIN_TSX = `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './auth';
import { PrefsProvider } from './prefs';
import './styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element #root was not found.');

createRoot(rootElement).render(
  <StrictMode>
    <BrowserRouter>
      <PrefsProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </PrefsProvider>
    </BrowserRouter>
  </StrictMode>,
);
`;

const REACT_PREFS_TSX = `import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  getInitialLocale,
  setStoredLocale,
  translate,
  type Locale,
  type MessageKey,
} from './lib/i18n';
import { applyTheme, getInitialTheme, type Theme } from './lib/theme';

export interface ToastMessage {
  id: number;
  text: string;
}

interface PrefsContextValue {
  theme: Theme;
  locale: Locale;
  toasts: ToastMessage[];
  toggleTheme: () => void;
  toggleLocale: () => void;
  t: (key: MessageKey) => string;
  pushToast: (text: string) => void;
}

const PrefsContext = createContext<PrefsContextValue | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => getInitialTheme());
  const [locale, setLocale] = useState<Locale>(() => getInitialLocale());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale((prev) => {
      const next = prev === 'en' ? 'vi' : 'en';
      setStoredLocale(next);
      return next;
    });
  }, []);

  const pushToast = useCallback((text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3500);
  }, []);

  const t = useCallback((key: MessageKey) => translate(locale, key), [locale]);

  const value = useMemo<PrefsContextValue>(
    () => ({ theme, locale, toasts, toggleTheme, toggleLocale, t, pushToast }),
    [theme, locale, toasts, toggleTheme, toggleLocale, t, pushToast],
  );

  return (
    <PrefsContext.Provider value={value}>
      {children}
      {toasts.length > 0 && (
        <div className="toast-stack" role="status" aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className="toast">
              {toast.text}
            </div>
          ))}
        </div>
      )}
    </PrefsContext.Provider>
  );
}

export function usePrefs(): PrefsContextValue {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error('usePrefs must be used within PrefsProvider.');
  return ctx;
}
`;

const REACT_AUTH_TSX = `import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { ApiClient, type AuthResponse, type AuthUser } from '@project/api-client';

export const ACCESS_TOKEN_KEY = 'template-p.access-token';
export const REFRESH_TOKEN_KEY = 'template-p.refresh-token';

export function getStoredAccessToken(): string | null {
  return window.localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getStoredRefreshToken(): string | null {
  return window.localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setStoredSession(accessToken: string, refreshToken: string): void {
  window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearStoredSession(): void {
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_TOKEN_KEY);
}

let sessionListeners: {
  onTokensRefreshed?: (session: AuthResponse) => void;
  onAuthExpired?: () => void;
} = {};

export const apiClient = new ApiClient({
  baseUrl: import.meta.env.VITE_API_BASE_URL ?? '',
  getAccessToken: getStoredAccessToken,
  getRefreshToken: getStoredRefreshToken,
  onTokensRefreshed: (session) => sessionListeners.onTokensRefreshed?.(session),
  onAuthExpired: () => sessionListeners.onAuthExpired?.(),
});

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<AuthUser>;
  updateProfile: (displayName: string) => Promise<AuthUser>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function useAuthSessionState() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(() => getStoredAccessToken());

  const applySession = useCallback((session: AuthResponse) => {
    setStoredSession(session.accessToken, session.refreshToken);
    setToken(session.accessToken);
    setUser(session.user);
  }, []);

  const clearSession = useCallback(() => {
    clearStoredSession();
    setToken(null);
    setUser(null);
  }, []);

  sessionListeners = { onTokensRefreshed: applySession, onAuthExpired: clearSession };
  return { user, setUser, token, applySession, clearSession };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { user, setUser, token, applySession, clearSession } = useAuthSessionState();

  const login = useCallback(
    async (email: string, password: string) =>
      applySession(await apiClient.login({ email, password })),
    [applySession],
  );
  const register = useCallback(
    async (email: string, password: string, displayName: string) =>
      applySession(await apiClient.register({ email, password, displayName })),
    [applySession],
  );
  const logout = useCallback(async () => {
    const refreshToken = getStoredRefreshToken();
    clearSession();
    if (refreshToken) await apiClient.logout(refreshToken).catch(() => undefined);
  }, [clearSession]);
  const refreshUser = useCallback(async () => {
    const current = await apiClient.me();
    setUser(current);
    return current;
  }, [setUser]);
  const updateProfile = useCallback(
    async (displayName: string) => {
      const updated = await apiClient.updateProfile({ displayName });
      setUser(updated);
      return updated;
    },
    [setUser],
  );
  const changePassword = useCallback(
    (currentPassword: string, newPassword: string) =>
      apiClient.changePassword({ currentPassword, newPassword }),
    [],
  );

  const isAdmin = user?.role === 'Admin' || (user?.roles ?? []).includes('Admin');
  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: token !== null,
      isAdmin,
      login,
      register,
      logout,
      refreshUser,
      updateProfile,
      changePassword,
    }),
    [user, token, isAdmin, login, register, logout, refreshUser, updateProfile, changePassword],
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
import { usePrefs } from './prefs';
import AdminPage from './pages/AdminPage';
import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';
import ProfilePage from './pages/ProfilePage';
import RegisterPage from './pages/RegisterPage';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return children;
}

function RequireAdmin({ children }: { children: ReactNode }) {
  const { isAuthenticated, isAdmin } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;
  return children;
}

function NavBar() {
  const { isAuthenticated, isAdmin, user, logout } = useAuth();
  const { theme, locale, toggleTheme, toggleLocale, t } = usePrefs();
  return (
    <header className="top-nav">
      <Link className="brand" to="/">
        {t('brand')}
      </Link>
      <nav className="nav-links" aria-label="Primary navigation">
        <button type="button" className="button button-secondary" onClick={toggleTheme}>
          {theme === 'light' ? t('darkMode') : t('lightMode')}
        </button>
        <button type="button" className="button button-secondary" onClick={toggleLocale}>
          {locale.toUpperCase()}
        </button>
        {isAuthenticated ? (
          <>
            <Link to="/dashboard">{t('navDashboard')}</Link>
            {isAdmin && <Link to="/admin">{t('navAdmin')}</Link>}
            <Link to="/profile">{t('navProfile')}</Link>
            {user && <span className="muted">{user.displayName}</span>}
            <button type="button" className="button button-secondary" onClick={() => void logout()}>
              {t('logout')}
            </button>
          </>
        ) : (
          <>
            <Link to="/login">{t('signInTitle')}</Link>
            <Link to="/register">{t('signUpTitle')}</Link>
          </>
        )}
      </nav>
    </header>
  );
}

export default function App() {
  return (
    <div className="app-shell">
      <NavBar />
      <main className="page">
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <RequireAdmin>
                <AdminPage />
              </RequireAdmin>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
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
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { usePrefs } from '../prefs';
import { getErrorMessage, validateEmail, validatePassword } from '../lib/validation';

function EmailPasswordFields(props: {
  email: string;
  password: string;
  emailError?: string;
  passwordError?: string;
  onEmail: (v: string) => void;
  onPassword: (v: string) => void;
}) {
  return (
    <>
      <div className="field">
        <label htmlFor="login-email">Email</label>
        <input
          id="login-email"
          type="email"
          value={props.email}
          onChange={(e) => props.onEmail(e.target.value)}
          autoComplete="email"
        />
        {props.emailError && <p className="field-error">{props.emailError}</p>}
      </div>
      <div className="field">
        <label htmlFor="login-password">Password</label>
        <input
          id="login-password"
          type="password"
          value={props.password}
          onChange={(e) => props.onPassword(e.target.value)}
          autoComplete="current-password"
        />
        {props.passwordError && <p className="field-error">{props.passwordError}</p>}
      </div>
    </>
  );
}

function LoginForm() {
  const { login } = useAuth();
  const { t } = usePrefs();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const emailError = validateEmail(email);
    const passwordError = validatePassword(password);
    if (emailError || passwordError) {
      setFieldErrors({ email: emailError ?? undefined, password: passwordError ?? undefined });
      return;
    }
    setFieldErrors({});
    setSubmitError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setSubmitError(getErrorMessage(error, 'Sign in failed.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="form" onSubmit={(e) => void handleSubmit(e)} noValidate>
      {submitError && (
        <div className="alert" role="alert">
          {submitError}
        </div>
      )}
      <EmailPasswordFields
        email={email}
        password={password}
        emailError={fieldErrors.email}
        passwordError={fieldErrors.password}
        onEmail={setEmail}
        onPassword={setPassword}
      />
      <button className="button" type="submit" disabled={submitting}>
        {submitting ? 'Signing in...' : t('signInTitle')}
      </button>
    </form>
  );
}

export default function LoginPage() {
  const { isAuthenticated } = useAuth();
  const { t } = usePrefs();
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;
  return (
    <section className="card auth-card">
      <h1>{t('signInTitle')}</h1>
      <LoginForm />
      <p className="muted">
        Need an account? <Link to="/register">{t('signUpTitle')}</Link>
      </p>
    </section>
  );
}
`;

const REACT_REGISTER_PAGE = `import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { usePrefs } from '../prefs';
import {
  getErrorMessage,
  validateDisplayName,
  validateEmail,
  validatePassword,
} from '../lib/validation';

function RegisterFields(props: {
  displayName: string;
  email: string;
  password: string;
  errors: { displayName?: string; email?: string; password?: string };
  onName: (v: string) => void;
  onEmail: (v: string) => void;
  onPassword: (v: string) => void;
}) {
  return (
    <>
      <div className="field">
        <label htmlFor="register-name">Display name</label>
        <input
          id="register-name"
          type="text"
          value={props.displayName}
          onChange={(e) => props.onName(e.target.value)}
          autoComplete="name"
        />
        {props.errors.displayName && <p className="field-error">{props.errors.displayName}</p>}
      </div>
      <div className="field">
        <label htmlFor="register-email">Email</label>
        <input
          id="register-email"
          type="email"
          value={props.email}
          onChange={(e) => props.onEmail(e.target.value)}
          autoComplete="email"
        />
        {props.errors.email && <p className="field-error">{props.errors.email}</p>}
      </div>
      <div className="field">
        <label htmlFor="register-password">Password</label>
        <input
          id="register-password"
          type="password"
          value={props.password}
          onChange={(e) => props.onPassword(e.target.value)}
          autoComplete="new-password"
        />
        {props.errors.password && <p className="field-error">{props.errors.password}</p>}
      </div>
    </>
  );
}

function RegisterForm() {
  const { register } = useAuth();
  const { t } = usePrefs();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    displayName?: string;
    email?: string;
    password?: string;
  }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errs = {
      displayName: validateDisplayName(displayName) ?? undefined,
      email: validateEmail(email) ?? undefined,
      password: validatePassword(password) ?? undefined,
    };
    if (errs.displayName || errs.email || errs.password) {
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});
    setSubmitError(null);
    setSubmitting(true);
    try {
      await register(email.trim(), password, displayName.trim());
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setSubmitError(getErrorMessage(error, 'Account creation failed.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="form" onSubmit={(e) => void handleSubmit(e)} noValidate>
      {submitError && (
        <div className="alert" role="alert">
          {submitError}
        </div>
      )}
      <RegisterFields
        displayName={displayName}
        email={email}
        password={password}
        errors={fieldErrors}
        onName={setDisplayName}
        onEmail={setEmail}
        onPassword={setPassword}
      />
      <button className="button" type="submit" disabled={submitting}>
        {submitting ? 'Creating account...' : t('signUpTitle')}
      </button>
    </form>
  );
}

export default function RegisterPage() {
  const { isAuthenticated } = useAuth();
  const { t } = usePrefs();
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;
  return (
    <section className="card auth-card">
      <h1>{t('signUpTitle')}</h1>
      <RegisterForm />
      <p className="muted">
        Already registered? <Link to="/login">{t('signInTitle')}</Link>
      </p>
    </section>
  );
}
`;

const REACT_PRODUCT_EDITOR_FORM = `import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import type { Product } from '@project/api-client';
import { apiClient } from '../auth';
import { usePrefs } from '../prefs';
import {
  getErrorMessage,
  validateProductDescription,
  validateProductName,
  validateProductPrice,
} from '../lib/validation';

interface ProductEditorProps {
  editingProduct: Product | null;
  onSaved: (product: Product, isEdit: boolean) => void;
  onCancelEdit: () => void;
}

interface EditorFieldsProps {
  name: string;
  description: string;
  price: string;
  fieldErrors: { name?: string; description?: string; price?: string };
  saving: boolean;
  isEditing: boolean;
  onName: (v: string) => void;
  onDescription: (v: string) => void;
  onPrice: (v: string) => void;
  onUpload: (e: ChangeEvent<HTMLInputElement>) => void;
  onCancel: () => void;
}

function ProductEditorFields(props: EditorFieldsProps) {
  const { t } = usePrefs();
  return (
    <>
      <div className="field">
        <label htmlFor="product-name">Name</label>
        <input
          id="product-name"
          type="text"
          value={props.name}
          onChange={(e) => props.onName(e.target.value)}
        />
        {props.fieldErrors.name && <p className="field-error">{props.fieldErrors.name}</p>}
      </div>
      <div className="field">
        <label htmlFor="product-description">Description</label>
        <textarea
          id="product-description"
          rows={2}
          value={props.description}
          onChange={(e) => props.onDescription(e.target.value)}
        />
        {props.fieldErrors.description && (
          <p className="field-error">{props.fieldErrors.description}</p>
        )}
      </div>
      <div className="field">
        <label htmlFor="product-price">Price</label>
        <input
          id="product-price"
          type="number"
          step="0.01"
          value={props.price}
          onChange={(e) => props.onPrice(e.target.value)}
        />
        {props.fieldErrors.price && <p className="field-error">{props.fieldErrors.price}</p>}
      </div>
      <div className="field">
        <label htmlFor="product-image">{t('uploadImage')}</label>
        <input id="product-image" type="file" accept="image/*" onChange={props.onUpload} />
      </div>
      <div className="toolbar">
        <button className="button" type="submit" disabled={props.saving}>
          {props.isEditing ? t('saveChanges') : t('createProduct')}
        </button>
        {props.isEditing && (
          <button type="button" className="button button-secondary" onClick={props.onCancel}>
            {t('cancel')}
          </button>
        )}
      </div>
    </>
  );
}

async function persistProduct(
  editingProduct: Product | null,
  input: { name: string; description: string; price: string; imageUrl: string },
) {
  const payload = {
    name: input.name.trim(),
    description: input.description.trim(),
    price: Number(input.price),
    imageUrl: input.imageUrl.trim() || null,
  };
  return editingProduct
    ? apiClient.updateProduct(editingProduct.id, payload)
    : apiClient.createProduct(payload);
}

function useProductFormState(
  editingProduct: Product | null,
  onSaved: (product: Product, isEdit: boolean) => void,
) {
  const { t, pushToast } = usePrefs();
  const [draft, setDraft] = useState({ name: '', description: '', price: '', imageUrl: '' });
  const [fieldErrors, setFieldErrors] = useState<EditorFieldsProps['fieldErrors']>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft({
      name: editingProduct?.name ?? '',
      description: editingProduct?.description ?? '',
      price: editingProduct ? String(editingProduct.price) : '',
      imageUrl: editingProduct?.imageUrl ?? '',
    });
    setFieldErrors({});
  }, [editingProduct]);

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await apiClient.uploadFile(file);
      setDraft((prev) => ({ ...prev, imageUrl: uploaded.url }));
      pushToast(t('imageUploaded'));
    } catch (error) {
      setFormError(getErrorMessage(error, 'Upload failed.'));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errs = {
      name: validateProductName(draft.name) ?? undefined,
      description: validateProductDescription(draft.description) ?? undefined,
      price: validateProductPrice(draft.price) ?? undefined,
    };
    if (errs.name || errs.description || errs.price) return setFieldErrors(errs);
    setFieldErrors({});
    setFormError(null);
    setSaving(true);
    try {
      onSaved(await persistProduct(editingProduct, draft), Boolean(editingProduct));
    } catch (error) {
      setFormError(getErrorMessage(error, 'Unable to save product.'));
    } finally {
      setSaving(false);
    }
  }

  return { draft, setDraft, fieldErrors, formError, saving, handleUpload, handleSubmit };
}

export default function ProductEditorForm({
  editingProduct,
  onSaved,
  onCancelEdit,
}: ProductEditorProps) {
  const { t } = usePrefs();
  const state = useProductFormState(editingProduct, onSaved);

  return (
    <div className="section">
      <h2>{editingProduct ? t('saveChanges') : t('createProduct')}</h2>
      <form className="form" onSubmit={(e) => void state.handleSubmit(e)} noValidate>
        {state.formError && (
          <div className="alert" role="alert">
            {state.formError}
          </div>
        )}
        <ProductEditorFields
          name={state.draft.name}
          description={state.draft.description}
          price={state.draft.price}
          fieldErrors={state.fieldErrors}
          saving={state.saving}
          isEditing={Boolean(editingProduct)}
          onName={(name) => state.setDraft((prev) => ({ ...prev, name }))}
          onDescription={(description) => state.setDraft((prev) => ({ ...prev, description }))}
          onPrice={(price) => state.setDraft((prev) => ({ ...prev, price }))}
          onUpload={(e) => void state.handleUpload(e)}
          onCancel={onCancelEdit}
        />
      </form>
    </div>
  );
}
`;

const REACT_DASHBOARD_PAGE = `import { useCallback, useEffect, useState } from 'react';
import type { Product } from '@project/api-client';
import { apiClient, useAuth } from '../auth';
import { usePrefs } from '../prefs';
import { getErrorMessage } from '../lib/validation';
import ProductEditorForm from '../components/ProductEditorForm';

interface ProductListProps {
  products: Product[];
  loading: boolean;
  loadError: string | null;
  page: number;
  totalPages: number;
  onEdit: (product: Product) => void;
  onDelete: (id: string) => void;
  onPageChange: (nextPage: number) => void;
}

function ProductRow(props: {
  product: Product;
  onEdit: (product: Product) => void;
  onDelete: (id: string) => void;
}) {
  const { t } = usePrefs();
  const { product } = props;
  return (
    <li className="product-item">
      <div className="product-meta">
        {product.imageUrl && (
          <img className="product-thumb" src={product.imageUrl} alt={product.name} />
        )}
        <div>
          <strong>{product.name}</strong>
          <p className="muted">{product.description}</p>
        </div>
      </div>
      <div className="product-actions">
        <span className="product-price">\${product.price.toFixed(2)}</span>
        <button
          type="button"
          className="button button-secondary"
          onClick={() => props.onEdit(product)}
        >
          {t('edit')}
        </button>
        <button
          type="button"
          className="button button-danger"
          onClick={() => props.onDelete(product.id)}
        >
          {t('delete')}
        </button>
      </div>
    </li>
  );
}

function ProductListSection(props: ProductListProps) {
  const { t } = usePrefs();
  return (
    <div className="section">
      <h2>Products</h2>
      {props.loading && <p className="muted">Loading products...</p>}
      {props.loadError && (
        <div className="alert" role="alert">
          {props.loadError}
        </div>
      )}
      {!props.loading && !props.loadError && props.products.length === 0 && (
        <p className="muted">{t('emptyProducts')}</p>
      )}
      {!props.loading && !props.loadError && props.products.length > 0 && (
        <ul className="product-list">
          {props.products.map((product) => (
            <ProductRow
              key={product.id}
              product={product}
              onEdit={props.onEdit}
              onDelete={props.onDelete}
            />
          ))}
        </ul>
      )}
      <div className="toolbar section">
        <button
          type="button"
          className="button button-secondary"
          disabled={props.page <= 1}
          onClick={() => props.onPageChange(Math.max(1, props.page - 1))}
        >
          {t('prevPage')}
        </button>
        <span className="muted">
          {props.page} / {props.totalPages}
        </span>
        <button
          type="button"
          className="button button-secondary"
          disabled={props.page >= props.totalPages}
          onClick={() => props.onPageChange(props.page + 1)}
        >
          {t('nextPage')}
        </button>
      </div>
    </div>
  );
}

function useDashboardData() {
  const { user, refreshUser } = useAuth();
  const { t, pushToast } = usePrefs();
  const [products, setProducts] = useState<Product[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadProducts = useCallback(async (targetPage: number, query: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await apiClient.getProducts({ page: targetPage, pageSize: 5, search: query });
      setProducts(result.items);
      setTotalPages(result.totalPages);
    } catch (error) {
      setLoadError(getErrorMessage(error, 'Unable to load products.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) void refreshUser().catch(() => undefined);
    void loadProducts(page, search);
  }, [user, refreshUser, loadProducts, page, search]);

  async function handleDelete(id: string) {
    try {
      await apiClient.deleteProduct(id);
      setProducts((prev) => prev.filter((item) => item.id !== id));
      pushToast(t('productDeleted'));
    } catch (error) {
      setLoadError(getErrorMessage(error, 'Unable to delete product.'));
    }
  }

  return {
    user,
    products,
    setProducts,
    page,
    setPage,
    totalPages,
    search,
    setSearch,
    loading,
    loadError,
    handleDelete,
  };
}

export default function DashboardPage() {
  const { t, pushToast } = usePrefs();
  const data = useDashboardData();
  const [editing, setEditing] = useState<Product | null>(null);

  return (
    <section className="card">
      <div className="dashboard-header">
        <div>
          <h1>{t('dashboardTitle')}</h1>
          {data.user && (
            <p className="muted">
              Signed in as {data.user.displayName} ({data.user.email})
            </p>
          )}
        </div>
        <div className="field">
          <input
            aria-label="Search products"
            type="search"
            placeholder={t('searchPlaceholder')}
            value={data.search}
            onChange={(e) => {
              data.setPage(1);
              data.setSearch(e.target.value);
            }}
          />
        </div>
      </div>
      <ProductListSection
        products={data.products}
        loading={data.loading}
        loadError={data.loadError}
        page={data.page}
        totalPages={data.totalPages}
        onEdit={setEditing}
        onDelete={(id) => void data.handleDelete(id)}
        onPageChange={data.setPage}
      />
      <ProductEditorForm
        editingProduct={editing}
        onSaved={(saved, isEdit) => {
          data.setProducts((prev) =>
            isEdit ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev],
          );
          pushToast(t(isEdit ? 'productUpdated' : 'productCreated'));
          setEditing(null);
        }}
        onCancelEdit={() => setEditing(null)}
      />
    </section>
  );
}
`;

const REACT_ADMIN_PAGE = `import { useEffect, useState } from 'react';
import type { AdminUser, RoleDto } from '@project/api-client';
import { apiClient } from '../auth';
import { usePrefs } from '../prefs';
import { getErrorMessage } from '../lib/validation';

export default function AdminPage() {
  const { t, pushToast } = usePrefs();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([apiClient.getAdminUsers(), apiClient.getAdminRoles()])
      .then(([loadedUsers, loadedRoles]) => {
        setUsers(loadedUsers);
        setRoles(loadedRoles);
      })
      .catch((err) => setError(getErrorMessage(err, 'Unable to load RBAC data.')));
  }, []);

  async function toggleRole(user: AdminUser, roleName: string) {
    const hasRole = user.roles.includes(roleName);
    const nextRoles = hasRole
      ? user.roles.filter((r) => r !== roleName)
      : [...user.roles, roleName];
    if (nextRoles.length === 0) return;

    try {
      const updated = await apiClient.assignUserRoles(user.id, nextRoles);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
      pushToast(t('rolesUpdated'));
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to update roles.'));
    }
  }

  return (
    <section className="card">
      <h1>{t('adminTitle')}</h1>
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      <ul className="product-list">
        {users.map((user) => (
          <li className="product-item" key={user.id}>
            <div>
              <strong>{user.displayName}</strong>
              <p className="muted">{user.email}</p>
            </div>
            <div className="product-actions">
              {roles.map((role) => (
                <button
                  key={role.id || role.name}
                  type="button"
                  className={user.roles.includes(role.name) ? 'button' : 'button button-secondary'}
                  onClick={() => void toggleRole(user, role.name)}
                >
                  {role.name}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
`;

const REACT_PROFILE_PAGE = `import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth';
import { usePrefs } from '../prefs';
import { getErrorMessage, validateDisplayName, validatePassword } from '../lib/validation';

function PasswordForm({ onError }: { onError: (msg: string | null) => void }) {
  const { changePassword } = useAuth();
  const { t, pushToast } = usePrefs();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  async function handlePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const err = validatePassword(newPassword);
    if (err) {
      onError(err);
      return;
    }
    onError(null);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      pushToast(t('passwordChanged'));
    } catch (e) {
      onError(getErrorMessage(e, 'Password change failed.'));
    }
  }

  return (
    <form className="form section" onSubmit={(e) => void handlePassword(e)}>
      <div className="field">
        <label htmlFor="current-password">Current password</label>
        <input
          id="current-password"
          type="password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="new-password">New password</label>
        <input
          id="new-password"
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
      </div>
      <button className="button" type="submit">
        {t('changePassword')}
      </button>
    </form>
  );
}

export default function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const { t, pushToast } = usePrefs();
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [error, setError] = useState<string | null>(null);

  async function handleProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const err = validateDisplayName(displayName);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    try {
      await updateProfile(displayName.trim());
      pushToast(t('profileUpdated'));
    } catch (e) {
      setError(getErrorMessage(e, 'Profile update failed.'));
    }
  }

  return (
    <section className="card">
      <h1>{t('profileTitle')}</h1>
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      <form className="form" onSubmit={(e) => void handleProfile(e)}>
        <div className="field">
          <label htmlFor="profile-name">Display name</label>
          <input
            id="profile-name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </div>
        <button className="button" type="submit">
          {t('updateProfile')}
        </button>
      </form>
      <PasswordForm onError={setError} />
    </section>
  );
}
`;

const REACT_APP_TEST = `import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { ACCESS_TOKEN_KEY, AuthProvider } from './auth';
import { PrefsProvider } from './prefs';

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  me: vi.fn(),
  getProducts: vi.fn(),
  createProduct: vi.fn(),
  updateProduct: vi.fn(),
  deleteProduct: vi.fn(),
  uploadFile: vi.fn(),
  getAdminUsers: vi.fn(),
  getAdminRoles: vi.fn(),
  assignUserRoles: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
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
    logout = mocks.logout;
    me = mocks.me;
    getProducts = mocks.getProducts;
    createProduct = mocks.createProduct;
    updateProduct = mocks.updateProduct;
    deleteProduct = mocks.deleteProduct;
    uploadFile = mocks.uploadFile;
    getAdminUsers = mocks.getAdminUsers;
    getAdminRoles = mocks.getAdminRoles;
    assignUserRoles = mocks.assignUserRoles;
    updateProfile = mocks.updateProfile;
    changePassword = mocks.changePassword;
  }

  return { ApiClient, ApiError };
});

const user = {
  id: 'user-1',
  email: 'ada@example.com',
  displayName: 'Ada Lovelace',
  role: 'Admin',
  roles: ['Admin'],
  permissions: ['products.write', 'users.manage'],
};

function renderApp(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <PrefsProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </PrefsProvider>
    </MemoryRouter>,
  );
}

describe('App', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
    mocks.login.mockResolvedValue({
      accessToken: 'test-token',
      refreshToken: 'test-refresh',
      expiresAtUtc: '2099-01-01T00:00:00Z',
      user,
    });
    mocks.logout.mockResolvedValue(undefined);
    mocks.me.mockResolvedValue(user);
    mocks.getProducts.mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 5,
      totalCount: 0,
      totalPages: 1,
    });
    mocks.createProduct.mockResolvedValue({
      id: 'product-1',
      name: 'Keyboard',
      description: 'A mechanical keyboard',
      price: 49.5,
      imageUrl: null,
      createdAtUtc: '2026-01-01T00:00:00Z',
    });
    mocks.deleteProduct.mockResolvedValue(undefined);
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

  it('signs in, stores tokens, creates and deletes a product, and toggles locale', async () => {
    renderApp('/login');

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } });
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
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(mocks.deleteProduct).toHaveBeenCalledWith('product-1');

    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    expect(screen.getByRole('button', { name: 'VI' })).toBeTruthy();
  });

  it('renders admin RBAC controls and profile settings for Admin users', async () => {
    mocks.getAdminUsers.mockResolvedValueOnce([
      { id: 'user-1', email: 'ada@example.com', displayName: 'Ada Lovelace', roles: ['Admin'] },
    ]);
    mocks.getAdminRoles.mockResolvedValueOnce([
      { id: 'role-admin', name: 'Admin', permissions: ['users.manage', 'products.write'] },
      { id: 'role-user', name: 'User', permissions: ['products.read'] },
    ]);

    renderApp('/login');
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    fireEvent.click(await screen.findByRole('link', { name: 'Admin RBAC' }));
    expect(await screen.findByText('ada@example.com')).toBeTruthy();
    expect(mocks.getAdminUsers).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('link', { name: 'Profile' }));
    expect(await screen.findByLabelText('Display name')).toBeTruthy();
  });
});
`;

export function getReactFrontendOperations(
  packageManager: string,
  qualityGate?: { maxFileLines?: number; maxFnLines?: number },
): FileOperation[] {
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
    createFile(
      'apps/frontend/eslint.config.js',
      buildReactEslintConfig(qualityGate?.maxFileLines, qualityGate?.maxFnLines),
    ),
    ...getSharedFrontendOperations('root', '/src/main.tsx'),
    createFile('apps/frontend/src/main.tsx', REACT_MAIN_TSX),
    createFile('apps/frontend/src/prefs.tsx', REACT_PREFS_TSX),
    createFile('apps/frontend/src/auth.tsx', REACT_AUTH_TSX),
    createFile('apps/frontend/src/App.tsx', REACT_APP_TSX),
    createFile('apps/frontend/src/pages/LoginPage.tsx', REACT_LOGIN_PAGE),
    createFile('apps/frontend/src/pages/RegisterPage.tsx', REACT_REGISTER_PAGE),
    createFile('apps/frontend/src/components/ProductEditorForm.tsx', REACT_PRODUCT_EDITOR_FORM),
    createFile('apps/frontend/src/pages/DashboardPage.tsx', REACT_DASHBOARD_PAGE),
    createFile('apps/frontend/src/pages/AdminPage.tsx', REACT_ADMIN_PAGE),
    createFile('apps/frontend/src/pages/ProfilePage.tsx', REACT_PROFILE_PAGE),
    createFile('apps/frontend/src/App.test.tsx', REACT_APP_TEST),
  ];
}
