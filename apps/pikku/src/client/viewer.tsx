import { StrictMode } from "react";

import { App } from "./app.tsx";

/**
 * The whole of the viewer, as the one thing a page of the site puts on the
 * screen. Which of its pages is shown is settled from the address.
 */
export const Viewer = () => (
  <StrictMode>
    <App />
  </StrictMode>
);
