import { describe, expect, it } from 'vitest';
import { proxyRoute, upstream } from './dev-proxy';

const web = 'web.127.0.0.1.nip.io:5173';

describe('local console proxy', () => {
  it.each([
    ['api.127.0.0.1.nip.io:5173', '/healthz', 'api'],
    [web, '/v1/auth/refresh', 'api'],
    ['localhost:5173', '/v1/me', 'api'],
    ['s3.127.0.0.1.nip.io:5173', '/v1/object', 's3'],
    ['s3.127.0.0.1.nip.io:5173', '/oauth2/object', 's3'],
    ['s3.127.0.0.1.nip.io:5173', '/rustfs/admin/v3/oidc/providers', 'blocked'],
    ['s3.127.0.0.1.nip.io:5173', '/rustfs/console/', 'blocked'],
    ['s3.127.0.0.1.nip.io:5173', '/minio/admin?version=3', 'blocked'],
    ['s3.127.0.0.1.nip.io:5173', '/bms/rustfs/admin/file.jpg', 's3'],
    [web, '/.well-known/openid-configuration', 'hydra'],
    [web, '/.well-known/jwks.json', 'hydra'],
    [web, '/oauth2/auth?client_id=rustfs', 'hydra'],
    [web, '/oauth2/token', 'hydra'],
    [web, '/userinfo?format=json', 'hydra'],
    [web, '/oidc/consent?consent_challenge=test', undefined],
    [web, '/oidc/login', undefined],
    [web, '/oidc-clients', undefined],
    [web, '/admin/clients', undefined],
    [web, '/api-status', undefined],
    [web, '/@vite/client', undefined],
  ])('routes %s%s', (host, url, expected) => {
    expect(proxyRoute(host, url)).toBe(expected);
  });

  it.each(['http', 'https'])('preserves the signed Host, path and query over %s', (scheme) => {
    const proxy = upstream(`${scheme}://127.0.0.1:9000`);
    const path = '/bms/a%2Fb//avatar%20x.jpg?X-Amz-Credential=a%2Fb&part=1&part=2';
    expect(proxy.changeOrigin).toBe(false);
    expect(proxy.rewrite?.('s3:' + path)).toBe(path);
  });

  it('rejects targets that would change request paths or forward embedded credentials', () => {
    expect(() => upstream('https://example.test/bucket')).toThrow();
    expect(() => upstream('https://user@example.test')).toThrow();
  });
});
