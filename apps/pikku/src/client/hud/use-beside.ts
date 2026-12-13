import { useSyncExternalStore } from "react";

/**
 * A panel opens beside the island on a screen at least this wide, which is
 * where the `sm` styles begin. On a narrower one it comes up over it.
 */
const BESIDE_FROM = "(min-width: 40rem)";

/** How much of the right of the screen a panel beside the island covers. */
export const PANEL_COVERS = 452;

const watch = (changed: () => void): (() => void) => {
  const query = window.matchMedia(BESIDE_FROM);
  query.addEventListener("change", changed);

  return () => {
    query.removeEventListener("change", changed);
  };
};

const read = (): boolean => window.matchMedia(BESIDE_FROM).matches;

/** Whether a panel opens beside the island, and not over the whole of it. */
export const useBeside = (): boolean => useSyncExternalStore(watch, read);
