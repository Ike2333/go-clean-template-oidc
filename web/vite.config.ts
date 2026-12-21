import { existsSync, readFileSync } from 'node:fs';
import { Agent } from 'node:https';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const backend = 'http://127.0.0.1:8080';

// 与 nginx.conf 一致，只代理公开协议端点。/oidc/* 是平台的登录和授权页面。
const oidcRoutes = '^/(?:oauth2/|(?:\\.well-known/(?:openid-configuration|jwks\\.json|oauth-authorization-server)|userinfo|credentials)(?:\\?|$))';

export default defineConfig(({ command }) => {
  const certFile = (name: string) => resolve(fileURLToPath(new URL('..', import.meta.url)), process.env.DEV_TLS_DIR || '.local-tls', name);
  const https = command === 'serve' && existsSync(certFile('dev-server.crt')) && existsSync(certFile('dev-server.key')) ? {
    cert: readFileSync(certFile('dev-server.crt')),
    key: readFileSync(certFile('dev-server.key')),
  } : undefined;
  const proxy = {
    '/v1/': { target: backend, changeOrigin: true },
    [oidcRoutes]: {
      target: process.env.HYDRA_PUBLIC_URL ?? 'https://127.0.0.1:4444',
      // 保留浏览器的 Host，包括对外端口。仅信任项目开发 CA。
      changeOrigin: false,
      agent: https && existsSync(certFile('dev-ca.crt')) ? new Agent({ ca: readFileSync(certFile('dev-ca.crt')) }) : undefined,
    },
  };

  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      strictPort: true,
      https,
      proxy,
    },
    preview: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,
      https,
      proxy,
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      restoreMocks: true,
    },
  };
});
