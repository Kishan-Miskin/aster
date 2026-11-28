import { useEffect, useState } from 'react';

export function useWakeLock(active: boolean) {
  const [supported] = useState(
    () => typeof navigator !== 'undefined' && 'wakeLock' in navigator
  );
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    if (!active || !supported) {
      setLocked(false);
      return;
    }

    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        sentinel = await navigator.wakeLock.request('screen');
        if (!cancelled) setLocked(true);
        sentinel.addEventListener('release', () => {
          if (!cancelled) setLocked(false);
        });
      } catch {
        if (!cancelled) setLocked(false);
      }
    };

    acquire();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !cancelled) {
        acquire();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      sentinel?.release().catch(() => {});
      setLocked(false);
    };
  }, [active, supported]);

  return { supported, locked };
}
