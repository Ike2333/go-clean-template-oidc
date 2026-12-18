import { useCallback, useEffect, useRef, useState } from 'react';

/** One full refresh-icon turn; repeated clicks restart this window. */
export const REFRESH_ANIMATION_MS = 700;

export interface RefreshGuard {
  spinning: boolean;
  spinKey: number;
  /**
   * Starts/restarts the icon animation.
   * @returns true only for an idle click that should call the backend.
   */
  beginRefresh: () => boolean;
}

/**
 * Debounces refresh clicks behind one icon rotation.
 * <p>
 * Clicks while the icon is spinning restart the rotation and return false, so
 * the caller must not hit the backend. Once the animation has fully stopped,
 * the next click returns true and performs the actual refresh.
 */
export function useRefreshGuard(durationMs = REFRESH_ANIMATION_MS): RefreshGuard {
  const [spinning, setSpinning] = useState(false);
  const [spinKey, setSpinKey] = useState(0);
  const activeRef = useRef(false);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    };
  }, []);

  const beginRefresh = useCallback(() => {
    setSpinKey((key) => key + 1);

    if (activeRef.current) {
      // Keep the existing animation window alive, but restart its deadline.
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        activeRef.current = false;
        setSpinning(false);
      }, durationMs);
      return false;
    }

    activeRef.current = true;
    setSpinning(true);
    timerRef.current = window.setTimeout(() => {
      activeRef.current = false;
      setSpinning(false);
    }, durationMs);
    return true;
  }, [durationMs]);

  return { spinning, spinKey, beginRefresh };
}
