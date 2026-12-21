import { translate as tr } from '../i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { checkUsernameAvailability } from '../lib/api';
import type { UsernameAvailabilityResp } from '../lib/api-types';

export type UsernameAvailabilityStatus = 'idle' | 'checking' | 'available' | 'taken' | 'error';

export interface UsernameAvailabilityHint {
  text: string;
  tone: 'success' | 'error' | 'neutral';
}

interface UsernameAvailabilityState {
  status: UsernameAvailabilityStatus;
  checkedUsername: string | null;
}

/** Usernames that can be sent to the availability endpoint. */
export function canCheckUsername(value: string): boolean {
  const normalized = value.trim();
  return normalized.length > 0 && normalized.length <= 64 && !/\s/.test(normalized);
}

/**
 * Builds the helper text for a completed/ongoing check. Returns null when the
 * latest check belongs to a different username, so stale results never leak
 * into the form.
 */
export function usernameAvailabilityMessage(
  status: UsernameAvailabilityStatus,
  checkedUsername: string | null,
  username: string,
): UsernameAvailabilityHint | null {
  if (!checkedUsername || checkedUsername !== username.trim()) return null;
  switch (status) {
    case 'checking':
      return { text: tr('正在检查用户名…'), tone: 'neutral' };
    case 'available':
      return { text: tr('用户名可用。'), tone: 'success' };
    case 'taken':
      return { text: tr('用户名已被占用，请换一个。'), tone: 'error' };
    case 'error':
      return { text: tr('暂时无法检查用户名，提交时后端会再次校验。'), tone: 'neutral' };
    default:
      return null;
  }
}

/**
 * Asynchronous username availability check shared by the registration form and
 * the admin user-create dialog. `check` is normally called on blur; it keeps
 * only the latest request's result, so fast edits cannot display a stale answer.
 */
export function useUsernameAvailability() {
  const [state, setState] = useState<UsernameAvailabilityState>({
    status: 'idle',
    checkedUsername: null,
  });
  const latestRequest = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const reset = useCallback(() => {
    latestRequest.current += 1;
    setState({ status: 'idle', checkedUsername: null });
  }, []);

  const check = useCallback(
    async (username: string): Promise<UsernameAvailabilityResp | null> => {
      const normalized = username.trim();
      if (!normalized) {
        reset();
        return null;
      }

      const requestId = latestRequest.current + 1;
      latestRequest.current = requestId;
      setState({ status: 'checking', checkedUsername: normalized });

      try {
        const result = await checkUsernameAvailability(normalized);
        if (!mounted.current || requestId !== latestRequest.current) return null;
        setState({
          status: result.available ? 'available' : 'taken',
          checkedUsername: normalized,
        });
        return result;
      } catch {
        if (!mounted.current || requestId !== latestRequest.current) return null;
        setState({ status: 'error', checkedUsername: normalized });
        return null;
      }
    },
    [reset],
  );

  return { ...state, check, reset };
}
