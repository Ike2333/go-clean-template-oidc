import {describe, expect, it} from 'vitest';
import {decodeAccessToken} from './jwt';

function tokenWithPayload(payload: Record<string, unknown>): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = btoa(JSON.stringify(payload));
  const base64url = (value: string) => value.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${base64url(header)}.${base64url(body)}.signature`;
}

describe('decodeAccessToken', () => {
  it('reads user id and timestamps', () => {
    const token = tokenWithPayload({
      sub: '42',
      jti: 'c0ffee00-0000-4000-8000-000000000000',
      iat: 1_800_000_000,
      exp: 1_800_021_600,
    });

    expect(decodeAccessToken(token)).toEqual({
      sub: '42',
      jti: 'c0ffee00-0000-4000-8000-000000000000',
      iat: 1_800_000_000,
      exp: 1_800_021_600,
    });
  });

  /**
   * Organization is a request header now; a legacy `org` claim must not leak
   * into the app's claim model.
   */
  it('ignores an organization claim from older tokens', () => {
    const claims = decodeAccessToken(tokenWithPayload({ sub: '42', org: 9 }));

    expect(claims).not.toBeNull();
    expect(claims).not.toHaveProperty('org');
  });

  it('tolerates missing optional claims', () => {
    expect(decodeAccessToken(tokenWithPayload({ sub: '7' }))).toEqual({
      sub: '7',
      jti: null,
      iat: null,
      exp: null,
    });
  });

  it('rejects malformed tokens', () => {
    expect(decodeAccessToken('not-a-token')).toBeNull();
    expect(decodeAccessToken('a.%%%.c')).toBeNull();
  });
});
