import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { installProxyRoutes, upstream } from './dev-proxy.ts';

function devServer(mode: string) {
  const web = fileURLToPath(new URL('.', import.meta.url));
  const root = resolve(web, '..');
  const env = loadEnv(mode, web, ['BACKEND_URL', 'RUSTFS_API_URL', 'HYDRA_PUBLIC_URL', 'DEV_TLS_DIR']);
  const tlsDir = resolve(root, env.DEV_TLS_DIR || loadEnv(mode, root, 'DEV_TLS_DIR').DEV_TLS_DIR || '.local-tls');
  const readCert = (name: string) => {
    const file = resolve(tlsDir, name);
    return existsSync(file) ? readFileSync(file) : undefined;
  };
  const cert = readCert('dev-server.crt');
  const key = readCert('dev-server.key');
  const ca = readCert('dev-ca.crt');

  return {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    https: cert && key ? { cert, key } : undefined,
    // Pass preflight to the Go and RustFS origin policies.
    cors: false as const,
    proxy: {
      'api:/': upstream(env.BACKEND_URL || 'http://127.0.0.1:8080', ca),
      's3:/': upstream(env.RUSTFS_API_URL || 'https://127.0.0.1:9000', ca),
      'hydra:/': upstream(env.HYDRA_PUBLIC_URL || 'https://127.0.0.1:4444', ca),
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const server = command === 'serve' ? devServer(mode) : undefined;
  return {
    plugins: [react(), {
      name: 'console-proxy-routes',
      apply: 'serve',
      configureServer: installProxyRoutes,
      configurePreviewServer: installProxyRoutes,
    }],
    server,
    preview: server,
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}', 'dev-proxy.test.ts'],
      restoreMocks: true,
    },
  };
});
