import { useCallback, useEffect, useRef } from "react";

/**
 * Links, arrow keys and swipes for a screen with several stops. `open` gets
 * the index, and whether it should be there right away.
 */
export function useStops(
  ids: string[],
  stop: number,
  anchorRef: React.RefObject<HTMLElement | null>,
  open: (index: number, instantly: boolean) => void,
) {
  const go = useCallback((index: number) => {
    if (!ids[index]) return;
    open(index, false);
    window.history.replaceState(null, "", `#${ids[index]}`);
  }, [ids, open]);

  // Links to a stop open it right away.
  useEffect(() => {
    const follow = () => {
      const index = ids.findIndex(id => `#${id}` === window.location.hash);
      if (index < 0) return;
      open(index, true);
      if (index > 0) anchorRef.current!.scrollIntoView({ behavior: "instant" });
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [anchorRef, ids, open]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      // Only the screen that fills most of the window listens.
      const away = (window.scrollY - anchorRef.current!.offsetTop) / window.innerHeight;
      if (away < -0.3 || away >= 0.7) return;
      const next = { ArrowLeft: stop - 1, ArrowRight: stop + 1, Escape: 0 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      go(next);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [anchorRef, go, stop]);

  return go;
}

const SWIPE = 48; // CSS pixels

/** On touch screens, a swipe goes to the next stop. */
export function useSwipe(turn: (by: number) => void) {
  const from = useRef<{ x: number; y: number } | null>(null);
  return {
    onPointerDown(event: React.PointerEvent) {
      const ownScroll = (event.target as Element).closest("[role=tablist]");
      from.current = event.pointerType === "mouse" || ownScroll ? null : { x: event.clientX, y: event.clientY };
    },
    onPointerUp(event: React.PointerEvent) {
      if (!from.current) return;
      const x = event.clientX - from.current.x, y = event.clientY - from.current.y;
      from.current = null;
      if (Math.abs(x) > SWIPE && Math.abs(x) > Math.abs(y) * 1.5) turn(-Math.sign(x));
    },
  };
}
