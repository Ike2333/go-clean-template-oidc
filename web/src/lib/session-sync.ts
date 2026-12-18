import { sessionStore } from './session';
import type { SessionSnapshot } from './session';

export const REFRESH_LEEWAY_MS = 60_000;

const CHANNEL_NAME = 'bms:auth-session';
const REFRESH_LOCK_NAME = 'bms:auth-refresh';
const PEER_QUERY_TIMEOUT_MS = 40;

type SessionSyncMessage =
  | { type: 'session'; accessToken: string; expiresAt: number; requestId?: string }
  | { type: 'logout' }
  | { type: 'session-query'; requestId: string };

let channel: BroadcastChannel | null = null;
let channelCtor: typeof BroadcastChannel | undefined;
const pendingPeerQueries = new Map<string, (snapshot: SessionSnapshot) => void>();
let querySequence = 0;

function isFreshSession(snapshot: SessionSnapshot | null, staleToken: string | null): snapshot is SessionSnapshot {
  if (!snapshot) return false;
  if (snapshot.accessToken === staleToken) return false;
  return snapshot.expiresAt - Date.now() > REFRESH_LEEWAY_MS;
}

function handleMessage(event: MessageEvent<SessionSyncMessage>) {
  const message = event.data;
  if (!message || typeof message !== 'object') return;

  if (message.type === 'logout') {
    sessionStore.clear();
    return;
  }

  if (message.type === 'session-query') {
    const current = sessionStore.get();
    if (isFreshSession(current, null)) {
      channel?.postMessage({
        type: 'session',
        accessToken: current.accessToken,
        expiresAt: current.expiresAt,
        requestId: message.requestId,
      } satisfies SessionSyncMessage);
    }
    return;
  }

  if (message.type === 'session' && typeof message.accessToken === 'string' && typeof message.expiresAt === 'number') {
    if (message.expiresAt <= Date.now()) return;
    const snapshot: SessionSnapshot = {
      accessToken: message.accessToken,
      expiresAt: message.expiresAt,
    };
    const current = sessionStore.get();
    if (!current || snapshot.expiresAt > current.expiresAt || snapshot.accessToken !== current.accessToken) {
      sessionStore.setSnapshot(snapshot.accessToken, snapshot.expiresAt);
    }
    if (message.requestId) {
      const resolver = pendingPeerQueries.get(message.requestId);
      if (resolver) {
        pendingPeerQueries.delete(message.requestId);
        resolver(snapshot);
      }
    }
  }
}

function ensureChannel(): BroadcastChannel | null {
  const currentCtor = globalThis.BroadcastChannel;
  if (typeof currentCtor !== 'function') {
    closeSessionSyncChannel();
    return null;
  }
  if (channel && channelCtor === currentCtor) return channel;

  closeSessionSyncChannel();
  try {
    const created = new currentCtor(CHANNEL_NAME);
    created.addEventListener('message', handleMessage as EventListener);
    channel = created;
    channelCtor = currentCtor;
    return created;
  } catch {
    return null;
  }
}

export function closeSessionSyncChannel() {
  if (channel) {
    channel.removeEventListener('message', handleMessage as EventListener);
    channel.close();
  }
  channel = null;
  channelCtor = undefined;
  pendingPeerQueries.clear();
}

export function initSessionSync() {
  ensureChannel();
}

export function broadcastSession(snapshot: SessionSnapshot) {
  ensureChannel()?.postMessage({
    type: 'session',
    accessToken: snapshot.accessToken,
    expiresAt: snapshot.expiresAt,
  } satisfies SessionSyncMessage);
}

export function broadcastLogout() {
  ensureChannel()?.postMessage({ type: 'logout' } satisfies SessionSyncMessage);
}

export async function withRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks;
  if (locks && typeof locks.request === 'function') {
    return locks.request(REFRESH_LOCK_NAME, task);
  }
  return task();
}

/**
 * Checks whether another tab already holds or just refreshed a valid access token.
 * Prevents concurrent multi-tab /auth/refresh calls from tripping server-side reuse detection.
 */
export async function syncSessionFromPeers(staleToken: string | null): Promise<boolean> {
  const existing = sessionStore.get();
  if (isFreshSession(existing, staleToken)) return true;

  const activeChannel = ensureChannel();
  if (!activeChannel) return false;

  const requestId = `q-${Date.now()}-${++querySequence}`;
  return new Promise<boolean>((resolve) => {
    const timer = globalThis.setTimeout(() => {
      pendingPeerQueries.delete(requestId);
      resolve(isFreshSession(sessionStore.get(), staleToken));
    }, PEER_QUERY_TIMEOUT_MS);

    pendingPeerQueries.set(requestId, (snapshot) => {
      if (!isFreshSession(snapshot, staleToken)) return;
      globalThis.clearTimeout(timer);
      resolve(true);
    });

    activeChannel.postMessage({ type: 'session-query', requestId } satisfies SessionSyncMessage);
  });
}
