import { describe, expect, it } from 'vitest';
import { proxyRoute, upstream } from './dev-proxy';

const origin = '192.168.3.186:5173';

describe('local console proxy', () => {
  it.each([
    [origin, '/healthz', 'api'],
    [origin, '/metrics', 'api'],
    [origin, '/swagger/index.html', 'api'],
    [origin, '/v1/auth/refresh', 'api'],
    ['127.0.0.1:5173', '/v1/me', 'api'],
    [origin, '/s3/v1/object', 's3'],
    [origin, '/s3/oauth2/object', 's3'],
    [origin, '/s3/rustfs/admin/v3/oidc/providers', 'blocked'],
    [origin, '/s3/rustfs/console/', 'blocked'],
    [origin, '/s3/minio/admin?version=3', 'blocked'],
    [origin, '/s3/bms/rustfs/admin/file.jpg', 's3'],
    [origin, '/.well-known/openid-configuration', 'hydra'],
    [origin, '/.well-known/jwks.json', 'hydra'],
    [origin, '/oauth2/auth?client_id=rustfs', 'hydra'],
    [origin, '/oauth2/token', 'hydra'],
    [origin, '/userinfo?format=json', 'hydra'],
    [origin, '/oidc/consent?consent_challenge=test', undefined],
    [origin, '/oidc/login', undefined],
    [origin, '/oidc-clients', undefined],
    [origin, '/admin/clients', undefined],
    [origin, '/api-status', undefined],
    [origin, '/@vite/client', undefined],
  ])('routes %s%s', (host, url, expected) => {
    expect(proxyRoute(host, url)).toBe(expected);
  });

  it.each(['http', 'https'])('strips /s3 while preserving the signed Host, path and query over %s', (scheme) => {
    const proxy = upstream(`${scheme}://127.0.0.1:9000`, '/s3');
    const path = '/bms/a%2Fb//avatar%20x.jpg?X-Amz-Credential=a%2Fb&part=1&part=2';
    expect(proxy.changeOrigin).toBe(false);
    expect(proxy.rewrite?.('s3:/s3' + path)).toBe(path);
  });

  it('rejects targets that would change request paths or forward embedded credentials', () => {
    expect(() => upstream('https://example.test/bucket')).toThrow();
    expect(() => upstream('https://user@example.test')).toThrow();
  });
});
