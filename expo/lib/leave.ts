import { useEffect, useRef } from "react";

/** Runs when this screen is closed, by any way back; not when another opens on top of it. */
export function useOnLeave(fn: () => void) {
  const latest = useRef(fn);
  latest.current = fn;
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
      // React may take an effect down and put it back at once: only a screen still gone a moment later was closed.
      setTimeout(() => {
        if (!open.current) latest.current();
      }, 0);
    };
  }, []);
}
