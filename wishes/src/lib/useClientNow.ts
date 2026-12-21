import { useCallback, useRef, useSyncExternalStore } from "react";

/** No external store: the clock is read once per mount, never re-fires. */
function noopSubscribe(): () => void {
  return () => {};
}

/**
 * The client's own clock, read once at mount — null until then. SSR HTML
 * and the hydration pass render the caller's static fallback (the deck's
 * date case); the true value appears on the first post-hydration pass, so
 * a server's UTC zone can never bake a local-clock phrase into the markup
 * (the evergreen-date fix). useSyncExternalStore, not setState-in-effect:
 * the subscription never fires, and the server snapshot keeps hydration
 * byte-identical with the server render.
 */
export function useClientNow(): Date | null {
  // The ref caches the one mount-time read — getSnapshot must return a
  // stable value between calls or React re-renders forever.
  const cached = useRef<Date | null>(null);
  const getSnapshot = useCallback((): Date | null => {
    cached.current ??= new Date();
    return cached.current;
  }, []);
  const getServerSnapshot = useCallback((): Date | null => null, []);
  return useSyncExternalStore(noopSubscribe, getSnapshot, getServerSnapshot);
}
