import { ProjectConfig } from '../types.js';

export function generateDockerCompose(config: ProjectConfig): string | null {
  if (config.database === 'none' || config.database === 'sqlite') {
    return null;
  }

  const dbName = `${config.projectName.replace(/[^a-zA-Z0-9]/g, '_')}_db`;

  if (config.database === 'postgres') {
    return `services:
  postgres:
    image: postgres:17-alpine
    container_name: ${config.projectName}-postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: ${dbName}
    ports:
      - '5432:5432'
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U postgres']
      interval: 5s
      timeout: 5s
      retries: 5

  pgadmin:
    image: dpage/pgadmin4:9.20
    container_name: ${config.projectName}-pgadmin
    restart: unless-stopped
    environment:
      PGADMIN_DEFAULT_EMAIL: admin@admin.com
      PGADMIN_DEFAULT_PASSWORD: admin
    ports:
      - '5055:80'
    depends_on:
      - postgres

volumes:
  postgres_data:
`;
  }

  if (config.database === 'mysql') {
    return `services:
  mysql:
    image: mysql:8.4
    container_name: ${config.projectName}-mysql
    restart: unless-stopped
    environment:
      MYSQL_ROOT_PASSWORD: root
      MYSQL_DATABASE: ${dbName}
    ports:
      - '3306:3306'
    volumes:
      - mysql_data:/var/lib/mysql
    healthcheck:
      test: ['CMD', 'mysqladmin', 'ping', '-h', 'localhost', '-u', 'root', '-proot']
      interval: 5s
      timeout: 5s
      retries: 5

  adminer:
    image: adminer:6
    container_name: ${config.projectName}-adminer
    restart: unless-stopped
    ports:
      - '8080:8080'
    depends_on:
      - mysql

volumes:
  mysql_data:
`;
  }

  return null;
}
