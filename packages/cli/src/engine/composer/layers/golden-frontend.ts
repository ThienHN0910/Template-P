import type { FileOperation } from '../operations.js';
import { getApiClientOperations } from './golden-frontend/api-client.js';
import { getReactFrontendOperations } from './golden-frontend/react.js';
import { getVueFrontendOperations } from './golden-frontend/vue.js';

export interface GoldenFrontendOptions {
  qualityGate?: {
    maxFileLines?: number;
    maxFnLines?: number;
  };
}

export function getGoldenFrontendOperations(
  frontend: 'vue' | 'react',
  packageManager: string,
  options: GoldenFrontendOptions = {},
): FileOperation[] {
  return [
    ...getApiClientOperations(),
    ...(frontend === 'react'
      ? getReactFrontendOperations(packageManager, options.qualityGate)
      : getVueFrontendOperations(packageManager, options.qualityGate)),
  ];
}
