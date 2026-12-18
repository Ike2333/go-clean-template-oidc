export interface SessionSnapshot {
  accessToken: string;
  expiresAt: number;
}

let current: SessionSnapshot | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/**
 * Access tokens live in memory only. The refresh token stays in the backend's
 * HttpOnly cookie and is never readable by this app.
 */
export const sessionStore = {
  get(): SessionSnapshot | null {
    return current;
  },
  set(accessToken: string, expiresInSeconds: number) {
    this.setSnapshot(accessToken, Date.now() + expiresInSeconds * 1000);
  },
  setSnapshot(accessToken: string, expiresAt: number) {
    current = { accessToken, expiresAt };
    emit();
  },
  clear() {
    if (current === null) return;
    current = null;
    emit();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
