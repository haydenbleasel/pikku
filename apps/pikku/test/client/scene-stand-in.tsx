import { mock } from "bun:test";

import type { IslandScene } from "../../src/client/scene/island-scene.tsx";

/**
 * The island as it is drawn needs a graphics card, which the tests have not
 * got. A page that shows the island is tested with this in the scene's
 * place: it draws nothing, and keeps what the page handed it.
 *
 * Importing this file is what puts it there, for every test that runs after.
 */

/** What a page hands the scene to draw. */
export type Handed = Parameters<typeof IslandScene>[0];

/** What the scene has been handed each time it was drawn, latest last. */
export const handed: Handed[] = [];

const StandIn = (props: Handed) => {
  handed.push(props);

  return <canvas data-scene="stand-in" />;
};

mock.module("../../src/client/scene/island-scene.tsx", () => ({
  IslandScene: StandIn,
}));
