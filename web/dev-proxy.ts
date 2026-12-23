import { Agent } from 'node:https';
import { isIP } from 'node:net';
import { posix } from 'node:path';
import type { Connect, ProxyOptions } from 'vite';

// Keep the public protocol routes in sync with nginx.conf. /oidc/* belongs to React.
const hydraPaths = /^\/(?:oauth2\/|(?:\.well-known\/(?:openid-configuration|jwks\.json|oauth-authorization-server)|userinfo|credentials)(?:\?|$))/;
const apiPaths = /^\/(?:v1\/|swagger(?:\/|$)|(?:healthz|metrics)(?:\?|$))/;

export function proxyRoute(_authority: string, path: string) {
  if (path.startsWith('/s3/')) {
    // Match the Nginx management route exclusion without changing signed URLs.
    try {
      const stripped = path.slice('/s3'.length);
      const pathname = posix.normalize(decodeURIComponent(stripped.split('?', 1)[0]));
      if (/^\/(rustfs|minio)\/(admin|console)(\/|$)/i.test(pathname)) return 'blocked';
    } catch {
      return 'blocked';
    }
    return 's3';
  }
  if (apiPaths.test(path)) return 'api';
  if (hydraPaths.test(path)) return 'hydra';
}

// Vite matches proxies by URL only. Add an internal routing tag before Vite
// matches, then strip just that tag without re-encoding signed paths or queries.
export function installProxyRoutes(server: { middlewares: Connect.Server }) {
  server.middlewares.use((req, res, next) => {
    const path = req.url ?? '';
    if (!path.startsWith('/')) {
      res.writeHead(400).end();
      return;
    }
    const authority = String(req.headers[':authority'] ?? req.headers.host ?? '');
    const route = proxyRoute(authority, path);
    if (route === 'blocked') {
      res.writeHead(404).end();
      return;
    }
    if (route) {
      req.url = route + ':' + path;
      req.headers['x-forwarded-proto'] = 'encrypted' in req.socket ? 'https' : 'http';
      req.headers['x-forwarded-for'] = req.socket.remoteAddress;
    } else if (path.startsWith('/oidc/')) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
    }
    next();
  });
}

export function upstream(target: string, stripPrefix = ''): ProxyOptions {
  const url = new URL(target);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Proxy targets must be HTTP(S) origins without credentials, paths or queries.');
  }
  return {
    target: url.origin,
    changeOrigin: false,
    rewrite: (path) => {
      const rest = path.slice(path.indexOf(':') + 1);
      return stripPrefix && rest.startsWith(stripPrefix) ? rest.slice(stripPrefix.length) : rest;
    },
    // Verify TLS against the upstream, even though the signed HTTP Host is public.
    agent: url.protocol === 'https:'
      ? new Agent({ servername: isIP(url.hostname) ? '' : url.hostname })
      : undefined,
  };
}
