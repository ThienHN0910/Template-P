import type { FileOperation } from '../../operations.js';
import { NPM_VERSIONS } from '../../../../versions.js';

function workspaceDependency(packageManager: string): string {
  return packageManager === 'npm' ? '*' : 'workspace:*';
}

const API_CLIENT_MODELS = `export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  imageUrl?: string | null;
  createdAtUtc: string;
  updatedAtUtc?: string | null;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface CreateProductRequest {
  name: string;
  description: string;
  price: number;
  imageUrl?: string | null;
}

export interface UpdateProductRequest {
  name: string;
  description: string;
  price: number;
  imageUrl?: string | null;
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: string;
  roles: string[];
  permissions: string[];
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

export interface UpdateProfileRequest {
  displayName: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresAtUtc: string;
  user: AuthUser;
}

export interface StoredObjectResult {
  key: string;
  url: string;
  sizeBytes: number;
  contentType: string;
}

export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  isActive: boolean;
  roles: string[];
  createdAtUtc: string;
}

export interface RoleDto {
  id: string;
  name: string;
  description: string;
  permissions: string[];
}
`;

const API_CLIENT_INDEX = `import type {
  AdminUser,
  AuthResponse,
  AuthUser,
  ChangePasswordRequest,
  CreateProductRequest,
  LoginRequest,
  PagedResult,
  Product,
  RegisterRequest,
  RoleDto,
  StoredObjectResult,
  UpdateProductRequest,
  UpdateProfileRequest,
} from './models.js';

export type {
  AdminUser,
  AuthResponse,
  AuthUser,
  ChangePasswordRequest,
  CreateProductRequest,
  LoginRequest,
  PagedResult,
  Product,
  RegisterRequest,
  RoleDto,
  StoredObjectResult,
  UpdateProductRequest,
  UpdateProfileRequest,
} from './models.js';

export interface ApiClientOptions {
  baseUrl?: string;
  getAccessToken?: () => string | null | undefined;
  getRefreshToken?: () => string | null | undefined;
  onTokensRefreshed?: (session: AuthResponse) => void;
  onAuthExpired?: () => void;
}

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
  for (const key of ['detail', 'message', 'title', 'error']) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value;
  }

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
  private readonly getRefreshToken?: () => string | null | undefined;
  private readonly onTokensRefreshed?: (session: AuthResponse) => void;
  private readonly onAuthExpired?: () => void;
  private refreshPromise: Promise<AuthResponse | null> | null = null;

  constructor(options: ApiClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? '').replace(/\\/+$/, '');
    this.getAccessToken = options.getAccessToken;
    this.getRefreshToken = options.getRefreshToken;
    this.onTokensRefreshed = options.onTokensRefreshed;
    this.onAuthExpired = options.onAuthExpired;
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

  refresh(refreshToken: string): Promise<AuthResponse> {
    return this.request<AuthResponse>('/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
  }

  logout(refreshToken: string): Promise<void> {
    return this.request<void>('/api/v1/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
  }

  me(): Promise<AuthUser> {
    return this.request<AuthUser>('/api/v1/auth/me');
  }

  updateProfile(request: UpdateProfileRequest): Promise<AuthUser> {
    return this.request<AuthUser>('/api/v1/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(request),
    });
  }

  changePassword(request: ChangePasswordRequest): Promise<void> {
    return this.request<void>('/api/v1/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  getProducts(
    params: { search?: string; page?: number; pageSize?: number } = {},
  ): Promise<PagedResult<Product>> {
    const query = new URLSearchParams();
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.page !== undefined) query.set('page', String(params.page));
    if (params.pageSize !== undefined) query.set('pageSize', String(params.pageSize));
    const qs = query.toString();
    return this.request<PagedResult<Product>>('/api/v1/products' + (qs ? '?' + qs : ''));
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

  updateProduct(id: string, request: UpdateProductRequest): Promise<Product> {
    return this.request<Product>('/api/v1/products/' + encodeURIComponent(id), {
      method: 'PUT',
      body: JSON.stringify(request),
    });
  }

  deleteProduct(id: string): Promise<void> {
    return this.request<void>('/api/v1/products/' + encodeURIComponent(id), {
      method: 'DELETE',
    });
  }

  uploadFile(file: File): Promise<StoredObjectResult> {
    const formData = new FormData();
    formData.append('file', file);
    return this.request<StoredObjectResult>('/api/v1/storage/upload', {
      method: 'POST',
      body: formData,
    });
  }

  getAdminUsers(): Promise<AdminUser[]> {
    return this.request<AdminUser[]>('/api/v1/admin/users');
  }

  getAdminRoles(): Promise<RoleDto[]> {
    return this.request<RoleDto[]>('/api/v1/admin/roles');
  }

  assignUserRoles(userId: string, roles: string[]): Promise<AdminUser> {
    return this.request<AdminUser>('/api/v1/admin/users/' + encodeURIComponent(userId) + '/roles', {
      method: 'PUT',
      body: JSON.stringify({ roles }),
    });
  }

  private async tryRefreshSession(): Promise<AuthResponse | null> {
    const currentRefresh = this.getRefreshToken?.();
    if (!currentRefresh) return null;
    if (!this.refreshPromise) {
      this.refreshPromise = this.refresh(currentRefresh)
        .then((session) => {
          this.onTokensRefreshed?.(session);
          return session;
        })
        .catch(() => {
          this.onAuthExpired?.();
          return null;
        })
        .finally(() => {
          this.refreshPromise = null;
        });
    }
    return this.refreshPromise;
  }

  private async request<T>(path: string, init: RequestInit = {}, canRetry = true): Promise<T> {
    const headers = new Headers(init.headers);
    if (init.body && !(init.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }
    const token = this.getAccessToken?.();
    if (token) headers.set('Authorization', 'Bearer ' + token);

    let response: Response;
    try {
      response = await fetch(this.baseUrl + path, { ...init, headers });
    } catch {
      throw new ApiError(0, 'Unable to reach the API. Check that the backend is running.');
    }

    const isAuthEndpoint =
      path.startsWith('/api/v1/auth/login') ||
      path.startsWith('/api/v1/auth/register') ||
      path.startsWith('/api/v1/auth/refresh');

    if (response.status === 401 && canRetry && !isAuthEndpoint && this.getRefreshToken) {
      const refreshed = await this.tryRefreshSession();
      if (refreshed) {
        return this.request<T>(path, init, false);
      }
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

export function getApiClientOperations(): FileOperation[] {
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
      test: 'vitest run',
    },
    devDependencies: {
      typescript: NPM_VERSIONS.typescript,
      vitest: NPM_VERSIONS.vitest,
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
  "include": ["src"],
  "exclude": ["src/**/*.test.ts"]
}
`;

  const clientTest = `import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClient } from './index.js';

describe('ApiClient refresh retry', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('performs single-flight 401 token refresh and retries concurrent callers', async () => {
    let accessToken: string | null = 'expired-access';
    let refreshToken: string | null = 'refresh-1';
    let refreshCalls = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/v1/auth/refresh')) {
        refreshCalls += 1;
        return new Response(
          JSON.stringify({
            accessToken: 'fresh-access',
            refreshToken: 'refresh-2',
            expiresAtUtc: '2099-01-01T00:00:00Z',
            user: {
              id: 'u1',
              email: 'a@b.c',
              displayName: 'Ada',
              role: 'User',
              roles: ['User'],
              permissions: [],
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      const auth = new Headers(init?.headers).get('Authorization');
      if (auth === 'Bearer expired-access') {
        return new Response(JSON.stringify({ detail: 'Expired' }), { status: 401 });
      }
      return new Response(
        JSON.stringify({ items: [], page: 1, pageSize: 10, totalCount: 0, totalPages: 1 }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });

    vi.stubGlobal('fetch', fetchMock);
    const client = new ApiClient({
      baseUrl: 'http://localhost:5000',
      getAccessToken: () => accessToken,
      getRefreshToken: () => refreshToken,
      onTokensRefreshed: (next) => {
        accessToken = next.accessToken;
        refreshToken = next.refreshToken;
      },
    });

    const [a, b] = await Promise.all([client.getProducts(), client.getProducts()]);
    expect(a.items).toEqual([]);
    expect(b.items).toEqual([]);
    expect(refreshCalls).toBe(1);
    expect(accessToken).toBe('fresh-access');
    expect(refreshToken).toBe('refresh-2');
  });
});
`;

  return [
    { kind: 'createFile', path: 'packages/api-client/package.json', content: JSON.stringify(packageJson, null, 2) + '\n' },
    { kind: 'createFile', path: 'packages/api-client/tsconfig.json', content: tsconfig },
    { kind: 'createFile', path: 'packages/api-client/src/models.ts', content: API_CLIENT_MODELS },
    { kind: 'createFile', path: 'packages/api-client/src/index.ts', content: API_CLIENT_INDEX },
    { kind: 'createFile', path: 'packages/api-client/src/client.test.ts', content: clientTest },
  ];
}

export { workspaceDependency };
