import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {ApiError, apiFetch, getMe, providerLogin, refreshAccessToken, switchOrganization, uploadAvatar, uploadOrganizationLogo} from './api';
import type {MeResp, PresignedUpload} from './api-types';
import {organizationStore} from './organization';
import {sessionStore} from './session';
import {closeSessionSyncChannel, initSessionSync} from './session-sync';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('API session handling', () => {
  beforeEach(() => {
    sessionStore.clear();
  });

  afterEach(() => {
    closeSessionSyncChannel();
    vi.unstubAllGlobals();
  });

  it('passes the remaining enrollment lifetime to the form without starting a session', async () => {
    const enrollment = { usernameRequired: true, expiresIn: 43 };
    const fetchMock = vi.fn().mockResolvedValueOnce(json(enrollment, 202));
    vi.stubGlobal('fetch', fetchMock);

    const result = await providerLogin({ providerId: 'test', state: 'attempt', code: 'authorization-code' });
    expect(result).toEqual(enrollment);
    expect(sessionStore.get()).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith('/v1/auth/providers/test/callback', expect.objectContaining({
      method: 'POST',
      credentials: 'include',
    }));
  });

  it('deduplicates concurrent refresh calls into one request', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(json({ accessToken: 'token-1', tokenType: 'Bearer', expiresIn: 3600 }));
    vi.stubGlobal('fetch', fetchMock);

    const [first, second] = await Promise.all([refreshAccessToken(), refreshAccessToken()]);

    expect(first).toBe(true);
    expect(second).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/v1/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    });
    expect(sessionStore.get()?.accessToken).toBe('token-1');
  });

  it('refreshes once and retries a 401 request with the new bearer token', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ detail: 'unauthorized' }, 401))
      .mockResolvedValueOnce(json({ accessToken: 'token-2', tokenType: 'Bearer', expiresIn: 3600 }))
      .mockResolvedValueOnce(
        json({
          id: 1,
          username: 'admin',
          alias: null,
          profile: null,
          avatar: null,
          email: null,
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const me = await apiFetch<{ username: string }>('/me');

    expect(me.username).toBe('admin');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const retryInit = fetchMock.mock.calls[2]?.[1] as RequestInit;
    expect(new Headers(retryInit.headers).get('Authorization')).toBe('Bearer token-2');
  });

  it('reuses a freshly rotated token on a delayed 401 without calling /auth/refresh again', async () => {
    sessionStore.set('old-token', 900);
    let resolveDelayed401!: (response: Response) => void;
    const delayed401 = new Promise<Response>((resolve) => {
      resolveDelayed401 = resolve;
    });

    const fetchMock = vi.fn((input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const auth = new Headers(init?.headers).get('Authorization');
      if (url === '/v1/auth/refresh') {
        return Promise.resolve(json({ accessToken: 'new-token', tokenType: 'Bearer', expiresIn: 900 }));
      }
      if (url === '/v1/first') {
        return Promise.resolve(auth === 'Bearer new-token' ? json({ ok: 1 }) : json({ detail: 'unauthorized' }, 401));
      }
      if (url === '/v1/second') {
        if (auth === 'Bearer new-token') return Promise.resolve(json({ ok: 2 }));
        return delayed401;
      }
      return Promise.resolve(json({}, 404));
    });
    vi.stubGlobal('fetch', fetchMock);

    const secondPromise = apiFetch<{ ok: number }>('/second');
    const firstResult = await apiFetch<{ ok: number }>('/first');
    // First request already refreshed the session; now release the delayed 401 from /second.
    resolveDelayed401(json({ detail: 'unauthorized' }, 401));
    const secondResult = await secondPromise;

    expect(firstResult).toEqual({ ok: 1 });
    expect(secondResult).toEqual({ ok: 2 });
    const refreshCalls = fetchMock.mock.calls.filter(([url]) => url === '/v1/auth/refresh');
    expect(refreshCalls).toHaveLength(1);
  });

  it('clears the in-memory session when refresh is rejected', async () => {
    sessionStore.set('stale-token', 3600);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ detail: 'unauthorized' }, 401)));

    expect(await refreshAccessToken()).toBe(false);
    expect(sessionStore.get()).toBeNull();
  });

  it('treats an empty 200 response as a successful result', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 200 })));

    await expect(
      apiFetch<void>('/me', { method: 'POST', body: { originalPwd: 'old', newPwd: 'new' } }),
    ).resolves.toBeUndefined();
  });

  it('adopts a fresh token from a peer tab via BroadcastChannel without calling /auth/refresh', async () => {
    const listenersByName = new Map<string, Set<FakeBroadcastChannel>>();
    class FakeBroadcastChannel {
      readonly name: string;
      private readonly listeners = new Set<(event: MessageEvent) => void>();

      constructor(name: string) {
        this.name = name;
        let peers = listenersByName.get(name);
        if (!peers) {
          peers = new Set();
          listenersByName.set(name, peers);
        }
        peers.add(this);
      }

      addEventListener(_type: string, listener: (event: MessageEvent) => void) {
        this.listeners.add(listener);
      }

      removeEventListener(_type: string, listener: (event: MessageEvent) => void) {
        this.listeners.delete(listener);
      }

      postMessage(data: unknown) {
        for (const peer of listenersByName.get(this.name) ?? []) {
          if (peer === this) continue;
          const event = new MessageEvent('message', { data });
          for (const listener of peer.listeners) listener(event);
        }
      }

      close() {
        listenersByName.get(this.name)?.delete(this);
        this.listeners.clear();
      }
    }

    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
    const peerTab = new FakeBroadcastChannel('bms:auth-session');
    const peerExpiresAt = Date.now() + 10 * 60_000;
    peerTab.addEventListener('message', (event) => {
      const msg = event.data as { type?: string; requestId?: string };
      if (msg.type === 'session-query' && msg.requestId) {
        peerTab.postMessage({
          type: 'session',
          accessToken: 'peer-token',
          expiresAt: peerExpiresAt,
          requestId: msg.requestId,
        });
      }
    });

    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    expect(await refreshAccessToken()).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sessionStore.get()).toEqual({ accessToken: 'peer-token', expiresAt: peerExpiresAt });

    // Peer logout clears this tab's in-memory session immediately.
    initSessionSync();
    peerTab.postMessage({ type: 'logout' });
    expect(sessionStore.get()).toBeNull();
    peerTab.close();
  });

  it('serializes refresh with navigator.locks and skips fetch when updated while waiting', async () => {
    const lockRequest = vi.fn(async (_name: string, task: () => Promise<boolean>) => {
      // Simulate another tab delivering a fresh token while this tab waited on the lock.
      sessionStore.set('synced-while-waiting', 900);
      return task();
    });
    vi.stubGlobal('navigator', { locks: { request: lockRequest } });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    expect(await refreshAccessToken()).toBe(true);
    expect(lockRequest).toHaveBeenCalledWith('bms:auth-refresh', expect.any(Function));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sessionStore.get()?.accessToken).toBe('synced-while-waiting');
  });
});

describe('API organization context', () => {
  beforeEach(() => {
    sessionStore.clear();
    organizationStore.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    organizationStore.clear();
  });

  it('sends the active organization through X-Organization-Id instead of the token', async () => {
    sessionStore.set('access-token', 3600);
    organizationStore.set(0);
    const fetchMock = vi.fn().mockResolvedValue(json({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await apiFetch('/me');

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/v1/me');
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const headers = new Headers(init.headers);
    expect(headers.get('X-Organization-Id')).toBe('0');
    expect(headers.get('Authorization')).toBe('Bearer access-token');
  });

  it('omits the organization header when no organization is selected', async () => {
    sessionStore.set('access-token', 3600);
    const fetchMock = vi.fn().mockResolvedValue(json({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await apiFetch('/me');

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/v1/me');
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(new Headers(init.headers).get('X-Organization-Id')).toBeNull();
  });

  it('recovers from a stale organization by clearing it and retrying /me', async () => {
    organizationStore.set(9);
    const me: MeResp = {
      id: 1,
      username: 'admin',
      alias: null,
      profile: null,
      avatar: null,
      email: null,
      isDefaultPassword: false,
      superAdmin: false,
      currentOrganization: { id: 0, code: 'global', name: 'Global', logo: null, status: 'ENABLED' },
      organizations: [],
      permissions: [],
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ detail: 'access denied' }, 403))
      .mockResolvedValueOnce(json(me));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getMe()).resolves.toEqual(me);

    expect(organizationStore.get()).toBeNull();
    const retryInit = fetchMock.mock.calls[1]?.[1] as RequestInit;
    expect(new Headers(retryInit.headers).get('X-Organization-Id')).toBeNull();
  });

  it('stores the target organization after a successful switch without rotating the token', async () => {
    sessionStore.set('access-token', 3600);
    organizationStore.set(0);
    const me: MeResp = {
      id: 1,
      username: 'admin',
      alias: null,
      profile: null,
      avatar: null,
      email: null,
      isDefaultPassword: false,
      superAdmin: true,
      currentOrganization: { id: 7, code: 'acme', name: 'Acme', logo: null, status: 'ENABLED' },
      organizations: [],
      permissions: [],
    };
    const fetchMock = vi.fn().mockResolvedValue(json(me));
    vi.stubGlobal('fetch', fetchMock);

    await switchOrganization({ organizationId: 7 });

    expect(organizationStore.get()).toBe(7);
    expect(sessionStore.get()?.accessToken).toBe('access-token');
  });
});

describe('media upload API', () => {
  afterEach(() => {
    closeSessionSyncChannel();
    vi.unstubAllGlobals();
  });

  const target: PresignedUpload = {
    uploadUrl: 'https://storage.example/bms/me/avatar/1/avatar.jpg?signature=abc',
    method: 'PUT',
    contentType: 'image/jpeg',
    headers: { 'Content-Type': 'image/jpeg', 'If-None-Match': '*' },
    objectKey: 'me/avatar/1/avatar.jpg',
    expiresAt: '2026-01-01T00:10:00Z',
  };

  it.each([
    { presignPath: '/v1/me/avatar/presign', confirmPath: '/v1/me/avatar/confirm', upload: uploadAvatar },
    {
      presignPath: '/v1/organization/42/logo',
      confirmPath: '/v1/organization/42/logo/confirm',
      upload: (blob: Blob) => uploadOrganizationLogo(42, blob),
    },
  ])('uploads directly and confirms with the app token at $confirmPath', async ({ presignPath, confirmPath, upload }) => {
    sessionStore.set('access-token', 3600);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json(target))
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const blob = new Blob(['avatar'], { type: 'image/jpeg' });

    await upload(blob);

    const [presignUrl, presignInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(presignUrl).toBe(presignPath);
    expect(JSON.parse(String(presignInit.body))).toEqual({ contentType: 'image/jpeg', size: 6 });
    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toBe(target.uploadUrl);
    expect(init.method).toBe('PUT');
    expect(init.credentials).toBe('omit');
    expect(init.referrerPolicy).toBe('no-referrer');
    expect(new Headers(init.headers).get('Content-Type')).toBe('image/jpeg');
    expect(new Headers(init.headers).get('If-None-Match')).toBe('*');
    expect(new Headers(init.headers).get('Authorization')).toBeNull();
    expect(init.body).toBe(blob);
    const [callbackUrl, callbackInit] = fetchMock.mock.calls[2] as [string, RequestInit];
    expect(callbackUrl).toBe(confirmPath);
    expect(new Headers(callbackInit.headers).get('Authorization')).toBe('Bearer access-token');
    expect(JSON.parse(String(callbackInit.body))).toEqual({ objectKey: target.objectKey });
  });

  it('reports a failed object storage upload', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json(target)).mockResolvedValueOnce(new Response(null, { status: 403 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(uploadAvatar(new Blob(['x'], { type: 'image/jpeg' }))).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

it('keeps exactly one version prefix for a pre-versioned request', async () => {
  const request = vi.fn().mockResolvedValue(new Response('{}'));
  vi.stubGlobal('fetch', request);
  await apiFetch('/v1/me');
  expect(request).toHaveBeenCalledWith('/v1/me', expect.objectContaining({ credentials: 'include' }));
});
