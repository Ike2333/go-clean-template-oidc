const STORAGE_KEY = 'bms:organization-id';

function readStored(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const value = Number(raw);
    return Number.isInteger(value) && value >= 0 ? value : null;
  } catch {
    return null;
  }
}

let current = readStored();

/**
 * The active organization is a request-scoped context, not part of the JWT.
 * It is persisted so a page reload keeps the last selection; the backend
 * validates every `X-Organization-Id` header, so a stale value is rejected and
 * the API layer falls back to the server-side default organization.
 */
export const organizationStore = {
  get(): number | null {
    return current;
  },
  set(organizationId: number | null) {
    current = organizationId;
    if (typeof window === 'undefined') return;
    try {
      if (organizationId === null) window.localStorage.removeItem(STORAGE_KEY);
      else window.localStorage.setItem(STORAGE_KEY, String(organizationId));
    } catch {
      // Storage can be unavailable in private mode; the in-memory value still works.
    }
  },
  clear() {
    organizationStore.set(null);
  },
};
