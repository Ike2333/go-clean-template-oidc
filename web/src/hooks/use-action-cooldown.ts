import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Minimum interval between two user-triggered API actions. The UI keeps the
 * control disabled while the action is in flight and for the remainder of the
 * interval, so a double click can never submit the same request twice.
 */
export const ACTION_COOLDOWN_MS = 1000;

/**
 * Leading-edge debounce for imperative controls such as action buttons and
 * status switches. The first click runs immediately; further clicks are
 * ignored until the cooldown has elapsed.
 */
export function useActionCooldown(cooldownMs = ACTION_COOLDOWN_MS) {
  const [coolingDown, setCoolingDown] = useState(false);
  const activeRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const run = useCallback(
    (action: () => void) => {
      if (activeRef.current) return false;
      activeRef.current = true;
      setCoolingDown(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        activeRef.current = false;
        setCoolingDown(false);
        timerRef.current = null;
      }, cooldownMs);
      action();
      return true;
    },
    [cooldownMs],
  );

  return { coolingDown, run };
}

/**
 * Guard for form submissions, where the trigger can also be the Enter key.
 * Validation should run before calling the returned predicate so a rejected
 * local form does not consume the cooldown.
 */
export function useSubmitGuard(cooldownMs = ACTION_COOLDOWN_MS) {
  const lastSubmitRef = useRef(0);

  return useCallback(() => {
    const now = Date.now();
    if (now - lastSubmitRef.current < cooldownMs) return false;
    lastSubmitRef.current = now;
    return true;
  }, [cooldownMs]);
}
