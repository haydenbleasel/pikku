import { Suspense, lazy } from "react";

import { Admin } from "./pages/admin.tsx";
import { Island } from "./pages/island.tsx";
import { pageFor } from "./routes.ts";
import { Note, Shell } from "./shell.tsx";

const fetchStudio = async () => {
  const page = await import("./pages/studio.tsx");

  return { default: page.Studio };
};

/**
 * The page for looking at the island while building it. The built site does
 * not have it: its address is no page there, and none of it is sent.
 */
const Studio = import.meta.env.DEV ? lazy(fetchStudio) : null;

/**
 * There is one page, the island, and everything else about Pikku opens over
 * it. Which of those is open to begin with is settled from the address. The
 * few pages for looking after the island are apart from it.
 */
export const App = () => {
  const current = pageFor(window.location.pathname, import.meta.env.DEV);

  if (Studio && current === "studio") {
    return (
      <Shell title="Studio">
        <Suspense>
          <Studio />
        </Suspense>
      </Shell>
    );
  }

  if (current === null || current === "studio") {
    return (
      <Shell title="Not found">
        <Note>There is nothing here. Pikku is on the island.</Note>
      </Shell>
    );
  }

  if (current === "admin") {
    return (
      <Shell title="Admin">
        <Admin />
      </Shell>
    );
  }

  return <Island opened={current === "island" ? null : current} />;
};
