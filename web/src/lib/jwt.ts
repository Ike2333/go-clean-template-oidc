export interface AccessTokenClaims {
  sub: string;
  jti: string | null;
  iat: number | null;
  exp: number | null;
}

function decodeBase64Url(value: string): string {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Decodes the (already server-verified) access token for display purposes only.
 * The token intentionally carries no organization: the active organization is
 * sent separately through the `X-Organization-Id` request header.
 */
export function decodeAccessToken(token: string): AccessTokenClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;

  try {
    const payload = JSON.parse(decodeBase64Url(parts[1])) as Record<string, unknown>;
    const sub = typeof payload.sub === 'string' ? payload.sub : null;
    if (!sub) return null;

    return {
      sub,
      jti: typeof payload.jti === 'string' ? payload.jti : null,
      iat: typeof payload.iat === 'number' ? payload.iat : null,
      exp: typeof payload.exp === 'number' ? payload.exp : null,
    };
  } catch {
    return null;
  }
}
