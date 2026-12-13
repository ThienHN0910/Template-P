import type { FileOperation } from '../operations.js';
import { NPM_VERSIONS } from '../../../versions.js';

export function getReactViteOperations(packageManager = 'pnpm'): FileOperation[] {
  const pkgJson = {
    name: '@project/frontend',
    version: '1.0.0',
    private: true,
    type: 'module',
    scripts: {
      dev: 'vite',
      build: 'tsc && vite build',
      preview: 'vite preview',
    },
    dependencies: {
      '@project/api-client': packageManager === 'npm' ? '*' : 'workspace:*',
      react: NPM_VERSIONS.react,
      'react-dom': NPM_VERSIONS['react-dom'],
    },
    devDependencies: {
      '@types/react': NPM_VERSIONS['@types/react'],
      '@types/react-dom': NPM_VERSIONS['@types/react-dom'],
      '@vitejs/plugin-react': NPM_VERSIONS['@vitejs/plugin-react'],
      tailwindcss: NPM_VERSIONS.tailwindcss,
      typescript: NPM_VERSIONS.typescript,
      vite: NPM_VERSIONS.vite,
    },
  };

  const viteConfig = `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
  },
});
`;

  const indexHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Template-P Fullstack App</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;

  const mainTsx = `import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.js';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
`;

  const appTsx = `import React, { useEffect, useState } from 'react';
import { ApiClient, type Product } from '@project/api-client';

const client = new ApiClient();

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    client.getProducts()
      .then((data) => setProducts(data))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main style={{ padding: '2rem', fontFamily: 'sans-serif' }}>
      <h1>Product Catalog (Golden Slice)</h1>
      {loading ? (
        <p>Loading products...</p>
      ) : (
        <ul>
          {products.map((p) => (
            <li key={p.id}>
              <strong>{p.name}</strong> - \${p.price} ({p.description})
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
`;


  const tsconfig = {
    compilerOptions: {
      target: 'ES2022',
      module: 'ESNext',
      moduleResolution: 'bundler',
      strict: true,
      esModuleInterop: true,
      skipLibCheck: true,
      forceConsistentCasingInFileNames: true,
      isolatedModules: true,
      noEmit: true,
      jsx: 'react-jsx',
      types: ['vite/client'],
    },
    include: ['src', 'vite.config.ts'],
  };

  return [
    { kind: 'createFile', path: 'apps/frontend/package.json', content: JSON.stringify(pkgJson, null, 2) + '\n' },
    { kind: 'createFile', path: 'apps/frontend/vite.config.ts', content: viteConfig },
    { kind: 'createFile', path: 'apps/frontend/tsconfig.json', content: JSON.stringify(tsconfig, null, 2) + '\n' },
    { kind: 'createFile', path: 'apps/frontend/index.html', content: indexHtml },
    { kind: 'createFile', path: 'apps/frontend/src/main.tsx', content: mainTsx },
    { kind: 'createFile', path: 'apps/frontend/src/App.tsx', content: appTsx },
  ];
}
