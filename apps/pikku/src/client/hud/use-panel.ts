import { useCallback, useEffect, useState } from "react";
import type { MouseEvent } from "react";

import { hrefFor, panelFor } from "../routes.ts";
import type { PanelId } from "../routes.ts";

/**
 * Whether a click on a link to a panel is the browser's to deal with: one
 * that asks for a new tab or window, which opens the panel's own address.
 * Any other click opens the panel here, over the island.
 */
export const isForBrowser = (event: MouseEvent): boolean =>
  event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0;

/**
 * Which panel is open over the island. Opening one changes the address
 * without leaving the page, so that it can be linked to, and so that going
 * back shuts it.
 */
export const usePanel = (
  opened: PanelId | null
): readonly [PanelId | null, (next: PanelId | null) => void] => {
  const [panel, setPanel] = useState(opened);

  useEffect(() => {
    const follow = (): void => {
      setPanel(panelFor(window.location.pathname));
    };

    window.addEventListener("popstate", follow);

    return () => {
      window.removeEventListener("popstate", follow);
    };
  }, []);

  const show = useCallback((next: PanelId | null): void => {
    window.history.pushState(null, "", hrefFor(next));
    setPanel(next);
  }, []);

  return [panel, show];
};
