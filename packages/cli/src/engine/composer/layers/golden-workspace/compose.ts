import { DOCKER_IMAGES } from '../../../../versions.js';

function lines(...content: string[]): string {
  return content.join('\n') + '\n';
}

export function buildGoldenCompose(projectName: string, isPostgres: boolean, hasFrontend: boolean): string {
  const backendEnvironment = (indent: string): string[] => [
    indent + 'ASPNETCORE_ENVIRONMENT: ${ASPNETCORE_ENVIRONMENT:-Production}',
    indent + `DATABASE_PROVIDER: ${isPostgres ? 'PostgreSQL' : 'SQLite'}`,
    isPostgres
      ? indent +
        'CONNECTION_STRING: Host=postgres;Port=5432;Database=${DB_NAME:-appdb};Username=${DB_USER:-postgres};Password=${DB_PASSWORD:?DB_PASSWORD is required - set it in .env}'
      : indent + 'CONNECTION_STRING: Data Source=/data/app.db',
    indent + 'JWT_KEY: ${JWT_KEY:?JWT_KEY is required - set a value of at least 32 characters in .env}',
    indent + 'JWT_ISSUER: ${JWT_ISSUER:-' + projectName + '}',
    indent + 'JWT_AUDIENCE: ${JWT_AUDIENCE:-' + projectName + '-client}',
    indent + 'CORS_ALLOWED_ORIGINS: ${CORS_ALLOWED_ORIGINS:-http://localhost:3000,http://localhost:8080}',
    indent + 'SEED_ADMIN_EMAIL: ${SEED_ADMIN_EMAIL:-}',
    indent + 'SEED_ADMIN_PASSWORD: ${SEED_ADMIN_PASSWORD:-}',
    indent + 'STORAGE_PROVIDER: ${STORAGE_PROVIDER:-local}',
    indent + 'STORAGE_SERVICE_URL: ${STORAGE_SERVICE_URL:-http://minio:9000}',
    indent + 'STORAGE_REGION: ${STORAGE_REGION:-us-east-1}',
    indent + 'STORAGE_BUCKET: ${STORAGE_BUCKET:-uploads}',
    indent + 'STORAGE_ACCESS_KEY: ${STORAGE_ACCESS_KEY:-minioadmin}',
    indent + 'STORAGE_SECRET_KEY: ${STORAGE_SECRET_KEY:-minioadmin}',
    indent + 'STORAGE_FORCE_PATH_STYLE: ${STORAGE_FORCE_PATH_STYLE:-true}',
    indent + 'CACHE_PROVIDER: ${CACHE_PROVIDER:-memory}',
    indent + 'REDIS_CONNECTION: ${REDIS_CONNECTION:-redis:6379}',
    indent + 'EMAIL_PROVIDER: ${EMAIL_PROVIDER:-console}',
    indent + 'SMTP_HOST: ${SMTP_HOST:-mailpit}',
    indent + 'SMTP_PORT: ${SMTP_PORT:-1025}',
    indent + 'OTEL_ENABLED: ${OTEL_ENABLED:-false}',
    indent + 'OTEL_EXPORTER_OTLP_ENDPOINT: ${OTEL_EXPORTER_OTLP_ENDPOINT:-}',
  ];

  const backendBuild = (indent: string): string[] => [
    indent + 'build:',
    indent + '  context: ..',
    indent + '  dockerfile: apps/backend/Dockerfile',
    indent + `image: ${projectName}-backend:latest`,
  ];

  const sqliteVolume = (indent: string): string[] =>
    isPostgres ? [] : [indent + 'volumes:', indent + '  - app-data:/data'];

  const content: string[] = [
    '# Full-stack docker compose for local development and demos.',
    '# Default startup runs only the core stack (db, migrate, backend, frontend).',
    '# Optional infra profiles: --profile storage | cache | email | otel | lb',
    'services:',
  ];

  if (isPostgres) {
    content.push(
      '  postgres:',
      `    image: ${DOCKER_IMAGES.postgres}`,
      '    restart: unless-stopped',
      '    environment:',
      '      POSTGRES_DB: ${DB_NAME:-appdb}',
      '      POSTGRES_USER: ${DB_USER:-postgres}',
      '      POSTGRES_PASSWORD: ${DB_PASSWORD:?DB_PASSWORD is required - set it in .env}',
      '    ports:',
      '      - "${DB_PORT:-5432}:5432"',
      '    volumes:',
      '      - pgdata:/var/lib/postgresql/data',
      '    healthcheck:',
      '      test: ["CMD-SHELL", "pg_isready -U $$POSTGRES_USER -d $$POSTGRES_DB"]',
      '      interval: 5s',
      '      timeout: 5s',
      '      retries: 10',
      '',
    );
  }

  content.push(
    '  migrate:',
    ...backendBuild('    '),
    '    command: ["--migrate"]',
    '    environment:',
    ...backendEnvironment('      '),
    ...sqliteVolume('    '),
  );
  if (isPostgres) {
    content.push('    depends_on:', '      postgres:', '        condition: service_healthy');
  }

  content.push(
    '',
    '  backend:',
    ...backendBuild('    '),
    '    restart: unless-stopped',
    '    environment:',
    ...backendEnvironment('      '),
    '    ports:',
    '      - "5000:5000"',
    '    healthcheck:',
    '      test: ["CMD-SHELL", "curl -fsS http://localhost:5000/api/health || exit 1"]',
    '      interval: 10s',
    '      timeout: 5s',
    '      retries: 5',
    '      start_period: 15s',
    ...sqliteVolume('    '),
    '    depends_on:',
    '      migrate:',
    '        condition: service_completed_successfully',
  );
  if (isPostgres) {
    content.push('      postgres:', '        condition: service_healthy');
  }

  if (hasFrontend) {
    content.push(
      '',
      '  frontend:',
      '    build:',
      '      context: ..',
      '      dockerfile: apps/frontend/Dockerfile',
      '      args:',
      '        VITE_API_BASE_URL: ${VITE_API_BASE_URL:-http://localhost:5000}',
      `    image: ${projectName}-frontend:latest`,
      '    restart: unless-stopped',
      '    ports:',
      '      - "3000:80"',
      '    depends_on:',
      '      - backend',
    );
  }

  content.push(
    '',
    '  minio:',
    `    image: ${DOCKER_IMAGES.minio}`,
    '    profiles: ["storage"]',
    '    restart: unless-stopped',
    '    command: server /data --console-address ":9001"',
    '    environment:',
    '      MINIO_ROOT_USER: ${STORAGE_ACCESS_KEY:-minioadmin}',
    '      MINIO_ROOT_PASSWORD: ${STORAGE_SECRET_KEY:-minioadmin}',
    '    ports:',
    '      - "9000:9000"',
    '      - "9001:9001"',
    '    volumes:',
    '      - miniodata:/data',
    '    healthcheck:',
    '      test: ["CMD-SHELL", "curl -fsS http://localhost:9000/minio/health/live || exit 1"]',
    '      interval: 10s',
    '      timeout: 5s',
    '      retries: 5',
    '',
    '  redis:',
    `    image: ${DOCKER_IMAGES.redis}`,
    '    profiles: ["cache"]',
    '    restart: unless-stopped',
    '    ports:',
    '      - "6379:6379"',
    '    volumes:',
    '      - redisdata:/data',
    '    healthcheck:',
    '      test: ["CMD", "redis-cli", "ping"]',
    '      interval: 5s',
    '      timeout: 3s',
    '      retries: 10',
    '',
    '  mailpit:',
    `    image: ${DOCKER_IMAGES.mailpit}`,
    '    profiles: ["email"]',
    '    restart: unless-stopped',
    '    ports:',
    '      - "1025:1025"',
    '      - "8025:8025"',
    '',
    '  otel-collector:',
    `    image: ${DOCKER_IMAGES.otelCollector}`,
    '    profiles: ["otel"]',
    '    restart: unless-stopped',
    '    command: ["--config=/etc/otelcol-contrib/config.yaml"]',
    '    ports:',
    '      - "4317:4317"',
    '      - "4318:4318"',
    '    volumes:',
    '      - ./otel-collector.yaml:/etc/otelcol-contrib/config.yaml:ro',
    '',
    '  nginx-lb:',
    `    image: ${DOCKER_IMAGES.nginx}`,
    '    profiles: ["lb"]',
    '    restart: unless-stopped',
    '    ports:',
    '      - "8080:80"',
    '    volumes:',
    '      - ./nginx/lb.conf:/etc/nginx/conf.d/default.conf:ro',
    '    depends_on:',
    '      backend:',
    '        condition: service_healthy',
    '',
    'volumes:',
    isPostgres ? '  pgdata:' : '  app-data:',
    '  miniodata:',
    '  redisdata:',
  );

  return lines(...content);
}

export function buildNginxLbConf(hasFrontend: boolean): string {
  const rootLocation = hasFrontend
    ? [
        '    location / {',
        '        proxy_pass http://frontend:80;',
        '        proxy_set_header Host $host;',
        '        proxy_set_header X-Forwarded-Proto $scheme;',
        '    }',
      ]
    : [
        '    location / {',
        '        proxy_pass http://backend_upstream;',
        '        proxy_set_header Host $host;',
        '        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;',
        '        proxy_set_header X-Forwarded-Proto $scheme;',
        '    }',
      ];

  return lines(
    'upstream backend_upstream {',
    '    least_conn;',
    '    server backend:5000;',
    '}',
    '',
    'server {',
    '    listen 80;',
    '    server_name _;',
    '',
    '    location /api/ {',
    '        proxy_pass http://backend_upstream;',
    '        proxy_http_version 1.1;',
    '        proxy_set_header Host $host;',
    '        proxy_set_header X-Real-IP $remote_addr;',
    '        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;',
    '        proxy_set_header X-Forwarded-Proto $scheme;',
    '    }',
    '',
    ...rootLocation,
    '}',
  );
}

export const COMPOSE_LB_OVERRIDE = lines(
  '# Combine with infra/compose.yaml when scaling backend replicas behind nginx-lb:',
  '# docker compose --env-file .env -f infra/compose.yaml -f infra/compose.lb.yaml --profile lb up -d --scale backend=2',
  'services:',
  '  backend:',
  '    ports: !reset []',
);

export const OTEL_COLLECTOR_YAML = lines(
  'receivers:',
  '  otlp:',
  '    protocols:',
  '      grpc:',
  '        endpoint: 0.0.0.0:4317',
  '      http:',
  '        endpoint: 0.0.0.0:4318',
  '',
  'processors:',
  '  batch:',
  '',
  'exporters:',
  '  debug:',
  '    verbosity: detailed',
  '',
  'service:',
  '  pipelines:',
  '    traces:',
  '      receivers: [otlp]',
  '      processors: [batch]',
  '      exporters: [debug]',
  '    metrics:',
  '      receivers: [otlp]',
  '      processors: [batch]',
  '      exporters: [debug]',
);
