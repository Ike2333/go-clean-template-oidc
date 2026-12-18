import { useEffect, useState } from 'react';

/** Returns the milliseconds remaining until `target`, updating every second. */
export function useCountdown(target: number | null): number {
  const [remaining, setRemaining] = useState(() => (target === null ? 0 : Math.max(0, target - Date.now())));

  useEffect(() => {
    if (target === null) {
      // oxlint-disable-next-line react/set-state-in-effect -- synchronize with the clock
      setRemaining(0);
      return;
    }
    const tick = () => setRemaining(Math.max(0, target - Date.now()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [target]);

  return remaining;
}
