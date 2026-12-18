import { readFileSync } from 'node:fs';
import { Agent } from 'node:https';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const backend = 'http://127.0.0.1:8080';

// 与 nginx.conf 一致，只代理公开协议端点。/oidc/* 是平台的登录和授权页面。
const oidcRoutes = '^/(?:oauth2/|(?:\\.well-known/(?:openid-configuration|jwks\\.json|oauth-authorization-server)|userinfo|credentials)(?:\\?|$))';

export default defineConfig(({ command }) => {
  const https = command === 'serve' ? {
    cert: readFileSync(new URL('../certs/dev-server.crt', import.meta.url)),
    key: readFileSync(new URL('../certs/dev-server.key', import.meta.url)),
  } : undefined;
  const proxy = {
    '/api/': { target: backend, changeOrigin: true },
    [oidcRoutes]: {
      target: process.env.HYDRA_PUBLIC_URL ?? 'https://127.0.0.1:4444',
      // 保留浏览器的 Host，包括对外端口。仅信任项目开发 CA。
      changeOrigin: false,
      agent: https && new Agent({ ca: readFileSync(new URL('../certs/dev-ca.crt', import.meta.url)) }),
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
