import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

const UNAVAILABLE = 'Fullscreen is unavailable in this view.';

export function useFullscreen(elementRef: RefObject<HTMLElement | null>, buttonRef: RefObject<HTMLButtonElement | null>) {
  const [active, setActive] = useState(false);
  const [error, setError] = useState('');
  const [supported] = useState(() => document.fullscreenEnabled !== false
    && typeof HTMLElement.prototype.requestFullscreen === 'function' && typeof document.exitFullscreen === 'function');
  const alive = useRef(false);
  const pending = useRef(false);

  useEffect(() => {
    alive.current = true;
    const ownedElement = elementRef.current;
    let wasActive = false;
    const change = () => {
      const next = document.fullscreenElement === elementRef.current;
      setActive(next);
      if (wasActive && !next) buttonRef.current?.focus({ preventScroll: true });
      wasActive = next;
    };
    const failure = () => setError(UNAVAILABLE);
    document.addEventListener('fullscreenchange', change);
    document.addEventListener('fullscreenerror', failure);
    change();
    return () => {
      alive.current = false;
      document.removeEventListener('fullscreenchange', change);
      document.removeEventListener('fullscreenerror', failure);
      if (document.fullscreenElement && document.fullscreenElement === ownedElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [elementRef, buttonRef]);

  const toggle = useCallback(async () => {
    const element = elementRef.current;
    if (pending.current) return;
    if (!element || !supported) { setError(UNAVAILABLE); return; }
    pending.current = true;
    setError('');
    try {
      if (document.fullscreenElement === element) await document.exitFullscreen();
      else await element.requestFullscreen();
      if (!alive.current && document.fullscreenElement === element) await document.exitFullscreen();
    } catch { if (alive.current) setError(UNAVAILABLE); }
    finally { pending.current = false; }
  }, [elementRef, supported]);

  return { active, supported, error: supported ? error : UNAVAILABLE, toggle };
}
