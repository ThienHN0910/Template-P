import type { FileOperation } from '../../operations.js';
import { NPM_VERSIONS } from '../../../../versions.js';
import { workspaceDependency } from './api-client.js';
import { createFile, frontendTsconfig, getSharedFrontendOperations, jsonFile } from './shared.js';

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

export function buildVueEslintConfig(maxFileLines = 350, maxFnLines = 60): string {
  return `import pluginVue from 'eslint-plugin-vue';
import tseslint from 'typescript-eslint';
import vueParser from 'vue-eslint-parser';

export default tseslint.config(
  {
    ignores: ['dist', 'coverage'],
  },
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/essential'],
  {
    files: ['**/*.vue'],
    languageOptions: {
      parser: vueParser,
      parserOptions: {
        parser: tseslint.parser,
        extraFileExtensions: ['.vue'],
      },
    },
  },
  {
    files: ['**/*.{ts,vue}'],
    rules: {
      'max-lines': ['error', { max: ${maxFileLines}, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: ${maxFnLines}, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ['**/*.test.ts'],
    rules: {
      'max-lines-per-function': 'off',
    },
  },
);
`;
}

const VUE_MAIN_TS = `import { createApp } from 'vue';
import App from './App.vue';
import { router } from './router';
import { pinia } from './stores/pinia';
import './styles.css';

createApp(App).use(pinia).use(router).mount('#app');
`;

const VUE_PINIA_TS = `import { createPinia } from 'pinia';

export const pinia = createPinia();
`;

const VUE_AUTH_STORAGE_TS = `export const ACCESS_TOKEN_KEY = 'template-p.access-token';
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
`;

const VUE_API_CLIENT_TS = `import { ApiClient, type AuthResponse } from '@project/api-client';
import { getStoredAccessToken, getStoredRefreshToken } from './auth-storage';

export const sessionHandlers: {
  onTokensRefreshed?: (session: AuthResponse) => void;
  onAuthExpired?: () => void;
} = {};

export const apiClient = new ApiClient({
  baseUrl: import.meta.env.VITE_API_BASE_URL ?? '',
  getAccessToken: getStoredAccessToken,
  getRefreshToken: getStoredRefreshToken,
  onTokensRefreshed: (session) => sessionHandlers.onTokensRefreshed?.(session),
  onAuthExpired: () => sessionHandlers.onAuthExpired?.(),
});
`;

const VUE_PREFS_STORE_TS = `import { ref } from 'vue';
import { defineStore } from 'pinia';
import {
  getInitialLocale,
  setStoredLocale,
  translate,
  type Locale,
  type MessageKey,
} from '../lib/i18n';
import { applyTheme, getInitialTheme, type Theme } from '../lib/theme';

export const usePrefsStore = defineStore('prefs', () => {
  const theme = ref<Theme>(getInitialTheme());
  const locale = ref<Locale>(getInitialLocale());
  const toasts = ref<Array<{ id: number; text: string }>>([]);

  applyTheme(theme.value);

  function toggleTheme() {
    theme.value = theme.value === 'light' ? 'dark' : 'light';
    applyTheme(theme.value);
  }

  function toggleLocale() {
    locale.value = locale.value === 'en' ? 'vi' : 'en';
    setStoredLocale(locale.value);
  }

  function t(key: MessageKey): string {
    return translate(locale.value, key);
  }

  function pushToast(text: string) {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    toasts.value.push({ id, text });
    window.setTimeout(() => {
      toasts.value = toasts.value.filter((item) => item.id !== id);
    }, 3500);
  }

  return { theme, locale, toasts, toggleTheme, toggleLocale, t, pushToast };
});
`;

const VUE_AUTH_STORE_TS = `import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import type { AuthResponse, AuthUser } from '@project/api-client';
import { apiClient, sessionHandlers } from '../lib/api-client';
import {
  clearStoredSession,
  getStoredAccessToken,
  getStoredRefreshToken,
  setStoredSession,
} from '../lib/auth-storage';

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null);
  const token = ref<string | null>(getStoredAccessToken());
  const isAuthenticated = computed(() => token.value !== null);
  const isAdmin = computed(
    () => user.value?.role === 'Admin' || (user.value?.roles ?? []).includes('Admin'),
  );

  function applySession(session: AuthResponse) {
    setStoredSession(session.accessToken, session.refreshToken);
    token.value = session.accessToken;
    user.value = session.user;
  }

  function clearSession() {
    clearStoredSession();
    token.value = null;
    user.value = null;
  }

  sessionHandlers.onTokensRefreshed = applySession;
  sessionHandlers.onAuthExpired = clearSession;

  async function login(email: string, password: string): Promise<void> {
    applySession(await apiClient.login({ email, password }));
  }

  async function register(email: string, password: string, displayName: string): Promise<void> {
    applySession(await apiClient.register({ email, password, displayName }));
  }

  async function logout(): Promise<void> {
    const refreshToken = getStoredRefreshToken();
    clearSession();
    if (refreshToken) {
      await apiClient.logout(refreshToken).catch(() => undefined);
    }
  }

  async function refreshUser(): Promise<AuthUser> {
    const currentUser = await apiClient.me();
    user.value = currentUser;
    return currentUser;
  }

  async function updateProfile(displayName: string): Promise<AuthUser> {
    const updated = await apiClient.updateProfile({ displayName });
    user.value = updated;
    return updated;
  }

  async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await apiClient.changePassword({ currentPassword, newPassword });
  }

  return {
    user,
    token,
    isAuthenticated,
    isAdmin,
    login,
    register,
    logout,
    refreshUser,
    updateProfile,
    changePassword,
  };
});
`;

const VUE_ROUTER_TS = `import { createRouter, createWebHistory } from 'vue-router';
import { pinia } from './stores/pinia';
import { useAuthStore } from './stores/auth';
import AdminView from './views/AdminView.vue';
import DashboardView from './views/DashboardView.vue';
import LoginView from './views/LoginView.vue';
import ProfileView from './views/ProfileView.vue';
import RegisterView from './views/RegisterView.vue';

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean;
    requiresAdmin?: boolean;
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
    {
      path: '/admin',
      name: 'admin',
      component: AdminView,
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    { path: '/profile', name: 'profile', component: ProfileView, meta: { requiresAuth: true } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});

router.beforeEach(async (to) => {
  const auth = useAuthStore(pinia);

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }

  if (to.meta.requiresAdmin && !auth.user && auth.isAuthenticated) {
    await auth.refreshUser().catch(() => undefined);
  }

  if (to.meta.requiresAdmin && !auth.isAdmin) {
    return { name: 'dashboard' };
  }

  if ((to.name === 'login' || to.name === 'register') && auth.isAuthenticated) {
    return { name: 'dashboard' };
  }

  return true;
});
`;

const VUE_APP_VUE = `<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useAuthStore } from './stores/auth';
import { usePrefsStore } from './stores/prefs';

const auth = useAuthStore();
const prefs = usePrefsStore();
const router = useRouter();

async function handleLogout() {
  await auth.logout();
  await router.push('/login');
}
</script>

<template>
  <div class="app-shell">
    <header class="top-nav">
      <RouterLink class="brand" to="/">{{ prefs.t('brand') }}</RouterLink>
      <nav class="nav-links" aria-label="Primary navigation">
        <button type="button" class="button button-secondary" @click="prefs.toggleTheme">
          {{ prefs.theme === 'light' ? prefs.t('darkMode') : prefs.t('lightMode') }}
        </button>
        <button type="button" class="button button-secondary" @click="prefs.toggleLocale">
          {{ prefs.locale.toUpperCase() }}
        </button>
        <template v-if="auth.isAuthenticated">
          <RouterLink to="/dashboard">{{ prefs.t('navDashboard') }}</RouterLink>
          <RouterLink v-if="auth.isAdmin" to="/admin">{{ prefs.t('navAdmin') }}</RouterLink>
          <RouterLink to="/profile">{{ prefs.t('navProfile') }}</RouterLink>
          <span v-if="auth.user" class="muted">{{ auth.user.displayName }}</span>
          <button type="button" class="button button-secondary" @click="handleLogout">
            {{ prefs.t('logout') }}
          </button>
        </template>
        <template v-else>
          <RouterLink to="/login">{{ prefs.t('signInTitle') }}</RouterLink>
          <RouterLink to="/register">{{ prefs.t('signUpTitle') }}</RouterLink>
        </template>
      </nav>
    </header>
    <main class="page">
      <RouterView />
    </main>
    <div v-if="prefs.toasts.length" class="toast-stack" role="status" aria-live="polite">
      <div v-for="toast in prefs.toasts" :key="toast.id" class="toast">{{ toast.text }}</div>
    </div>
  </div>
</template>
`;

const VUE_LOGIN_VIEW = `<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { usePrefsStore } from '../stores/prefs';
import { getErrorMessage, validateEmail, validatePassword } from '../lib/validation';

const auth = useAuthStore();
const prefs = usePrefsStore();
const router = useRouter();

const email = ref('');
const password = ref('');
const errors = reactive<{ email?: string; password?: string }>({});
const submitError = ref<string | null>(null);
const submitting = ref(false);

async function handleSubmit() {
  const emailError = validateEmail(email.value);
  const passwordError = validatePassword(password.value);
  errors.email = emailError ?? undefined;
  errors.password = passwordError ?? undefined;
  if (emailError || passwordError) return;

  submitError.value = null;
  submitting.value = true;
  try {
    await auth.login(email.value.trim(), password.value);
    await router.push('/dashboard');
  } catch (error) {
    submitError.value = getErrorMessage(error, 'Sign in failed.');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <section class="card auth-card">
    <h1>{{ prefs.t('signInTitle') }}</h1>
    <form class="form" novalidate @submit.prevent="handleSubmit">
      <div v-if="submitError" class="alert" role="alert">{{ submitError }}</div>
      <div class="field">
        <label for="login-email">Email</label>
        <input id="login-email" v-model="email" type="email" autocomplete="email" />
        <p v-if="errors.email" class="field-error">{{ errors.email }}</p>
      </div>
      <div class="field">
        <label for="login-password">Password</label>
        <input
          id="login-password"
          v-model="password"
          type="password"
          autocomplete="current-password"
        />
        <p v-if="errors.password" class="field-error">{{ errors.password }}</p>
      </div>
      <button class="button" type="submit" :disabled="submitting">
        {{ submitting ? 'Signing in...' : prefs.t('signInTitle') }}
      </button>
    </form>
    <p class="muted">
      Need an account? <RouterLink to="/register">{{ prefs.t('signUpTitle') }}</RouterLink>
    </p>
  </section>
</template>
`;

const VUE_REGISTER_VIEW = `<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { usePrefsStore } from '../stores/prefs';
import {
  getErrorMessage,
  validateDisplayName,
  validateEmail,
  validatePassword,
} from '../lib/validation';

const auth = useAuthStore();
const prefs = usePrefsStore();
const router = useRouter();

const displayName = ref('');
const email = ref('');
const password = ref('');
const errors = reactive<{ displayName?: string; email?: string; password?: string }>({});
const submitError = ref<string | null>(null);
const submitting = ref(false);

async function handleSubmit() {
  const displayNameError = validateDisplayName(displayName.value);
  const emailError = validateEmail(email.value);
  const passwordError = validatePassword(password.value);
  errors.displayName = displayNameError ?? undefined;
  errors.email = emailError ?? undefined;
  errors.password = passwordError ?? undefined;
  if (displayNameError || emailError || passwordError) return;

  submitError.value = null;
  submitting.value = true;
  try {
    await auth.register(email.value.trim(), password.value, displayName.value.trim());
    await router.push('/dashboard');
  } catch (error) {
    submitError.value = getErrorMessage(error, 'Account creation failed.');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <section class="card auth-card">
    <h1>{{ prefs.t('signUpTitle') }}</h1>
    <form class="form" novalidate @submit.prevent="handleSubmit">
      <div v-if="submitError" class="alert" role="alert">{{ submitError }}</div>
      <div class="field">
        <label for="register-name">Display name</label>
        <input id="register-name" v-model="displayName" type="text" autocomplete="name" />
        <p v-if="errors.displayName" class="field-error">{{ errors.displayName }}</p>
      </div>
      <div class="field">
        <label for="register-email">Email</label>
        <input id="register-email" v-model="email" type="email" autocomplete="email" />
        <p v-if="errors.email" class="field-error">{{ errors.email }}</p>
      </div>
      <div class="field">
        <label for="register-password">Password</label>
        <input
          id="register-password"
          v-model="password"
          type="password"
          autocomplete="new-password"
        />
        <p v-if="errors.password" class="field-error">{{ errors.password }}</p>
      </div>
      <button class="button" type="submit" :disabled="submitting">
        {{ submitting ? 'Creating account...' : prefs.t('signUpTitle') }}
      </button>
    </form>
    <p class="muted">
      Already registered? <RouterLink to="/login">{{ prefs.t('signInTitle') }}</RouterLink>
    </p>
  </section>
</template>
`;

const VUE_DASHBOARD_VIEW = `<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue';
import type { Product } from '@project/api-client';
import { apiClient } from '../lib/api-client';
import { useAuthStore } from '../stores/auth';
import { usePrefsStore } from '../stores/prefs';
import {
  getErrorMessage,
  validateProductDescription,
  validateProductName,
  validateProductPrice,
} from '../lib/validation';

const auth = useAuthStore();
const prefs = usePrefsStore();

const products = ref<Product[]>([]);
const page = ref(1);
const totalPages = ref(1);
const search = ref('');
const loading = ref(true);
const loadError = ref<string | null>(null);

const editingId = ref<string | null>(null);
const name = ref('');
const description = ref('');
const price = ref('');
const imageUrl = ref('');
const errors = reactive<{ name?: string; description?: string; price?: string }>({});
const formError = ref<string | null>(null);
const saving = ref(false);

async function loadProducts() {
  loading.value = true;
  loadError.value = null;
  try {
    const res = await apiClient.getProducts({
      page: page.value,
      pageSize: 5,
      search: search.value,
    });
    products.value = res.items;
    totalPages.value = res.totalPages;
  } catch (error) {
    loadError.value = getErrorMessage(error, 'Unable to load products.');
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  if (!auth.user) void auth.refreshUser().catch(() => undefined);
  void loadProducts();
});

watch([page, search], () => void loadProducts());

function resetForm() {
  editingId.value = null;
  name.value = '';
  description.value = '';
  price.value = '';
  imageUrl.value = '';
  errors.name = undefined;
  errors.description = undefined;
  errors.price = undefined;
}

function startEdit(product: Product) {
  editingId.value = product.id;
  name.value = product.name;
  description.value = product.description;
  price.value = String(product.price);
  imageUrl.value = product.imageUrl ?? '';
}

async function handleUpload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    const uploaded = await apiClient.uploadFile(file);
    imageUrl.value = uploaded.url;
    prefs.pushToast(prefs.t('imageUploaded'));
  } catch (error) {
    formError.value = getErrorMessage(error, 'Upload failed.');
  }
}

async function handleSubmit() {
  const nameError = validateProductName(name.value);
  const descError = validateProductDescription(description.value);
  const priceError = validateProductPrice(price.value);
  errors.name = nameError ?? undefined;
  errors.description = descError ?? undefined;
  errors.price = priceError ?? undefined;
  if (nameError || descError || priceError) return;

  formError.value = null;
  saving.value = true;
  try {
    const payload = {
      name: name.value.trim(),
      description: description.value.trim(),
      price: Number(price.value),
      imageUrl: imageUrl.value.trim() || null,
    };
    if (editingId.value) {
      const updated = await apiClient.updateProduct(editingId.value, payload);
      products.value = products.value.map((p) => (p.id === editingId.value ? updated : p));
      prefs.pushToast(prefs.t('productUpdated'));
    } else {
      const created = await apiClient.createProduct(payload);
      products.value.unshift(created);
      prefs.pushToast(prefs.t('productCreated'));
    }
    resetForm();
  } catch (error) {
    formError.value = getErrorMessage(error, 'Unable to save product.');
  } finally {
    saving.value = false;
  }
}

async function handleDelete(id: string) {
  try {
    await apiClient.deleteProduct(id);
    products.value = products.value.filter((p) => p.id !== id);
    prefs.pushToast(prefs.t('productDeleted'));
  } catch (error) {
    loadError.value = getErrorMessage(error, 'Unable to delete product.');
  }
}
</script>

<template>
  <section class="card">
    <div class="dashboard-header">
      <div>
        <h1>{{ prefs.t('dashboardTitle') }}</h1>
        <p v-if="auth.user" class="muted">
          Signed in as {{ auth.user.displayName }} ({{ auth.user.email }})
        </p>
      </div>
      <div class="field">
        <input
          v-model="search"
          type="search"
          :placeholder="prefs.t('searchPlaceholder')"
          @input="page = 1"
        />
      </div>
    </div>

    <div class="section">
      <h2>Products</h2>
      <p v-if="loading" class="muted">Loading products...</p>
      <div v-else-if="loadError" class="alert" role="alert">{{ loadError }}</div>
      <p v-else-if="products.length === 0" class="muted">{{ prefs.t('emptyProducts') }}</p>
      <ul v-else class="product-list">
        <li v-for="product in products" :key="product.id" class="product-item">
          <div class="product-meta">
            <img
              v-if="product.imageUrl"
              class="product-thumb"
              :src="product.imageUrl"
              :alt="product.name"
            />
            <div>
              <strong>{{ product.name }}</strong>
              <p class="muted">{{ product.description }}</p>
            </div>
          </div>
          <div class="product-actions">
            <span class="product-price">\${{ product.price.toFixed(2) }}</span>
            <button type="button" class="button button-secondary" @click="startEdit(product)">
              {{ prefs.t('edit') }}
            </button>
            <button type="button" class="button button-danger" @click="handleDelete(product.id)">
              {{ prefs.t('delete') }}
            </button>
          </div>
        </li>
      </ul>
      <div class="toolbar section">
        <button
          type="button"
          class="button button-secondary"
          :disabled="page <= 1"
          @click="page = Math.max(1, page - 1)"
        >
          {{ prefs.t('prevPage') }}
        </button>
        <span class="muted">{{ page }} / {{ totalPages }}</span>
        <button
          type="button"
          class="button button-secondary"
          :disabled="page >= totalPages"
          @click="page += 1"
        >
          {{ prefs.t('nextPage') }}
        </button>
      </div>
    </div>

    <div class="section">
      <h2>{{ editingId ? prefs.t('saveChanges') : prefs.t('createProduct') }}</h2>
      <form class="form" novalidate @submit.prevent="handleSubmit">
        <div v-if="formError" class="alert" role="alert">{{ formError }}</div>
        <div class="field">
          <label for="product-name">Name</label>
          <input id="product-name" v-model="name" type="text" />
          <p v-if="errors.name" class="field-error">{{ errors.name }}</p>
        </div>
        <div class="field">
          <label for="product-description">Description</label>
          <textarea id="product-description" v-model="description" rows="2" />
          <p v-if="errors.description" class="field-error">{{ errors.description }}</p>
        </div>
        <div class="field">
          <label for="product-price">Price</label>
          <input id="product-price" v-model="price" type="number" step="0.01" />
          <p v-if="errors.price" class="field-error">{{ errors.price }}</p>
        </div>
        <div class="field">
          <label for="product-image">{{ prefs.t('uploadImage') }}</label>
          <input id="product-image" type="file" accept="image/*" @change="handleUpload" />
        </div>
        <div class="toolbar">
          <button class="button" type="submit" :disabled="saving">
            {{ editingId ? prefs.t('saveChanges') : prefs.t('createProduct') }}
          </button>
          <button v-if="editingId" type="button" class="button button-secondary" @click="resetForm">
            {{ prefs.t('cancel') }}
          </button>
        </div>
      </form>
    </div>
  </section>
</template>
`;

const VUE_ADMIN_VIEW = `<script setup lang="ts">
import { onMounted, ref } from 'vue';
import type { AdminUser, RoleDto } from '@project/api-client';
import { apiClient } from '../lib/api-client';
import { usePrefsStore } from '../stores/prefs';
import { getErrorMessage } from '../lib/validation';

const prefs = usePrefsStore();
const users = ref<AdminUser[]>([]);
const roles = ref<RoleDto[]>([]);
const error = ref<string | null>(null);

onMounted(async () => {
  try {
    const [loadedUsers, loadedRoles] = await Promise.all([
      apiClient.getAdminUsers(),
      apiClient.getAdminRoles(),
    ]);
    users.value = loadedUsers;
    roles.value = loadedRoles;
  } catch (err) {
    error.value = getErrorMessage(err, 'Unable to load RBAC data.');
  }
});

async function toggleRole(user: AdminUser, roleName: string) {
  const hasRole = user.roles.includes(roleName);
  const nextRoles = hasRole ? user.roles.filter((r) => r !== roleName) : [...user.roles, roleName];
  if (nextRoles.length === 0) return;
  try {
    const updated = await apiClient.assignUserRoles(user.id, nextRoles);
    users.value = users.value.map((u) => (u.id === user.id ? updated : u));
    prefs.pushToast(prefs.t('rolesUpdated'));
  } catch (err) {
    error.value = getErrorMessage(err, 'Unable to update roles.');
  }
}
</script>

<template>
  <section class="card">
    <h1>{{ prefs.t('adminTitle') }}</h1>
    <div v-if="error" class="alert" role="alert">{{ error }}</div>
    <ul class="product-list">
      <li v-for="user in users" :key="user.id" class="product-item">
        <div>
          <strong>{{ user.displayName }}</strong>
          <p class="muted">{{ user.email }}</p>
        </div>
        <div class="product-actions">
          <button
            v-for="role in roles"
            :key="role.id"
            type="button"
            :class="user.roles.includes(role.name) ? 'button' : 'button button-secondary'"
            @click="toggleRole(user, role.name)"
          >
            {{ role.name }}
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>
`;

const VUE_PROFILE_VIEW = `<script setup lang="ts">
import { ref } from 'vue';
import { useAuthStore } from '../stores/auth';
import { usePrefsStore } from '../stores/prefs';
import { getErrorMessage, validateDisplayName, validatePassword } from '../lib/validation';

const auth = useAuthStore();
const prefs = usePrefsStore();

const displayName = ref(auth.user?.displayName ?? '');
const currentPassword = ref('');
const newPassword = ref('');
const error = ref<string | null>(null);

async function handleProfile() {
  const err = validateDisplayName(displayName.value);
  if (err) {
    error.value = err;
    return;
  }
  error.value = null;
  try {
    await auth.updateProfile(displayName.value.trim());
    prefs.pushToast(prefs.t('profileUpdated'));
  } catch (e) {
    error.value = getErrorMessage(e, 'Profile update failed.');
  }
}

async function handlePassword() {
  const err = validatePassword(newPassword.value);
  if (err) {
    error.value = err;
    return;
  }
  error.value = null;
  try {
    await auth.changePassword(currentPassword.value, newPassword.value);
    currentPassword.value = '';
    newPassword.value = '';
    prefs.pushToast(prefs.t('passwordChanged'));
  } catch (e) {
    error.value = getErrorMessage(e, 'Password change failed.');
  }
}
</script>

<template>
  <section class="card">
    <h1>{{ prefs.t('profileTitle') }}</h1>
    <div v-if="error" class="alert" role="alert">{{ error }}</div>
    <form class="form" @submit.prevent="handleProfile">
      <div class="field">
        <label for="profile-name">Display name</label>
        <input id="profile-name" v-model="displayName" />
      </div>
      <button class="button" type="submit">{{ prefs.t('updateProfile') }}</button>
    </form>
    <form class="form section" @submit.prevent="handlePassword">
      <div class="field">
        <label for="current-password">Current password</label>
        <input id="current-password" v-model="currentPassword" type="password" />
      </div>
      <div class="field">
        <label for="new-password">New password</label>
        <input id="new-password" v-model="newPassword" type="password" />
      </div>
      <button class="button" type="submit">{{ prefs.t('changePassword') }}</button>
    </form>
  </section>
</template>
`;

const VUE_AUTH_TEST = `import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@project/api-client';
import { ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY } from '../lib/auth-storage';
import { useAuthStore } from './auth';
import { usePrefsStore } from './prefs';

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  me: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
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
    logout = mocks.logout;
    me = mocks.me;
    updateProfile = mocks.updateProfile;
    changePassword = mocks.changePassword;
  }

  return { ApiClient, ApiError: MockApiError };
});

const user = {
  id: 'user-1',
  email: 'ada@example.com',
  displayName: 'Ada Lovelace',
  role: 'Admin',
  roles: ['Admin'],
  permissions: ['products.write', 'users.manage'],
};

describe('auth and prefs stores', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
    setActivePinia(createPinia());
    mocks.login.mockResolvedValue({
      accessToken: 'test-token',
      refreshToken: 'refresh-token',
      expiresAtUtc: '2099-01-01T00:00:00Z',
      user,
    });
    mocks.logout.mockResolvedValue(undefined);
    mocks.me.mockResolvedValue(user);
    mocks.updateProfile.mockResolvedValue({ ...user, displayName: 'Ada Updated' });
  });

  it('stores tokens on login, updates profile, and clears session on logout', async () => {
    const auth = useAuthStore();
    expect(auth.isAuthenticated).toBe(false);

    await auth.login('ada@example.com', 'password123');
    expect(auth.isAuthenticated).toBe(true);
    expect(auth.isAdmin).toBe(true);
    expect(window.localStorage.getItem(ACCESS_TOKEN_KEY)).toBe('test-token');
    expect(window.localStorage.getItem(REFRESH_TOKEN_KEY)).toBe('refresh-token');

    await auth.updateProfile('Ada Updated');
    expect(auth.user?.displayName).toBe('Ada Updated');

    await auth.logout();
    expect(auth.isAuthenticated).toBe(false);
    expect(window.localStorage.getItem(ACCESS_TOKEN_KEY)).toBeNull();
  });

  it('toggles theme and i18n locale in prefs store', () => {
    const prefs = usePrefsStore();
    expect(prefs.theme).toBe('light');
    expect(prefs.locale).toBe('en');

    prefs.toggleTheme();
    prefs.toggleLocale();

    expect(prefs.theme).toBe('dark');
    expect(prefs.locale).toBe('vi');
  });

  it('keeps the session empty when login fails', async () => {
    mocks.login.mockRejectedValueOnce(new ApiError(401, 'Invalid email or password.'));
    const auth = useAuthStore();

    await expect(auth.login('ada@example.com', 'wrong-password')).rejects.toMatchObject({
      status: 401,
    });
    expect(auth.isAuthenticated).toBe(false);
  });

  it('derives Admin vs standard RBAC flags and translates locales', async () => {
    mocks.login.mockResolvedValueOnce({
      accessToken: 'tok',
      refreshToken: 'ref',
      expiresAtUtc: '2099-01-01T00:00:00Z',
      user: { ...user, role: 'User', roles: ['User'], permissions: ['products.read'] },
    });
    const auth = useAuthStore();
    await auth.login('user@example.com', 'password123');
    expect(auth.isAdmin).toBe(false);

    const prefs = usePrefsStore();
    const enTitle = prefs.t('dashboardTitle');
    prefs.toggleLocale();
    expect(prefs.t('dashboardTitle')).not.toBe(enTitle);
  });
});
`;

export function getVueFrontendOperations(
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
    createFile(
      'apps/frontend/eslint.config.js',
      buildVueEslintConfig(qualityGate?.maxFileLines, qualityGate?.maxFnLines),
    ),
    ...getSharedFrontendOperations('app', '/src/main.ts'),
    createFile('apps/frontend/src/main.ts', VUE_MAIN_TS),
    createFile('apps/frontend/src/App.vue', VUE_APP_VUE),
    createFile('apps/frontend/src/router.ts', VUE_ROUTER_TS),
    createFile('apps/frontend/src/lib/auth-storage.ts', VUE_AUTH_STORAGE_TS),
    createFile('apps/frontend/src/lib/api-client.ts', VUE_API_CLIENT_TS),
    createFile('apps/frontend/src/stores/pinia.ts', VUE_PINIA_TS),
    createFile('apps/frontend/src/stores/prefs.ts', VUE_PREFS_STORE_TS),
    createFile('apps/frontend/src/stores/auth.ts', VUE_AUTH_STORE_TS),
    createFile('apps/frontend/src/views/LoginView.vue', VUE_LOGIN_VIEW),
    createFile('apps/frontend/src/views/RegisterView.vue', VUE_REGISTER_VIEW),
    createFile('apps/frontend/src/views/DashboardView.vue', VUE_DASHBOARD_VIEW),
    createFile('apps/frontend/src/views/AdminView.vue', VUE_ADMIN_VIEW),
    createFile('apps/frontend/src/views/ProfileView.vue', VUE_PROFILE_VIEW),
    createFile('apps/frontend/src/stores/auth.test.ts', VUE_AUTH_TEST),
  ];
}
