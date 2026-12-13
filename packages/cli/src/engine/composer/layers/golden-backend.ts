import type { FileOperation } from '../operations.js';
import { getGoldenMigrationOperations } from './golden-migrations.js';
import { getGoldenDomainOperations } from './golden-backend/domain.js';
import { getGoldenApplicationOperations } from './golden-backend/application.js';
import { getGoldenInfrastructureOperations } from './golden-backend/infrastructure.js';
import { getGoldenApiOperations } from './golden-backend/api.js';

/**
 * Complete-base DDD backend for the golden .NET 10 Clean presets.
 *
 * Isolates third-party infrastructure behind Application Capability Ports
 * (IStorageService, IEmailSender, ICacheService, IBackgroundJobQueue) with
 * zero-infra defaults and ready-to-enable S3/R2, SMTP/Resend, Redis, and
 * OpenTelemetry adapters, plus JWT refresh-token rotation and policy RBAC.
 */
export function getGoldenBackendOperations(
  database: 'postgresql' | 'sqlite',
): FileOperation[] {
  return [
    ...getGoldenDomainOperations(),
    ...getGoldenApplicationOperations(),
    ...getGoldenInfrastructureOperations(),
    ...getGoldenApiOperations(database),
    ...getGoldenMigrationOperations(),
  ];
}
