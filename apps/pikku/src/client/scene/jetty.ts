import { hashUnit } from "../../world/random.ts";
import { heightAt } from "./ground.ts";
import { JETTY, METRES_PER_UNIT, onJetty, toGround } from "./island.ts";
import { beam, box } from "./kit.ts";
import { TIMBER, TIMBER_DARK, TIMBER_PALE, blend, shade } from "./palette.ts";
import { lantern, post } from "./props.ts";
import { createPiece, setDown } from "./site.ts";
import type { Site } from "./site.ts";

/**
 * The jetty: a deck of planks on squared posts, running out over the
 * shallows. It is built along its own length, which is +x, from where it
 * leaves the shore.
 */

const START = JETTY.start * METRES_PER_UNIT;
const LENGTH = JETTY.length * METRES_PER_UNIT;
const HALF_WIDTH = JETTY.halfWidth * METRES_PER_UNIT;
const DECK = JETTY.deck;

const PLANK = 0.46;
const PLANK_GAP = 0.025;
const PLANK_THICK = 0.08;
const POST_WIDTH = 0.3;

/** How far the posts stand above the planks. */
const POST_RISE = 0.62;

/** How far along each pair of posts stands, in metres. */
const POST_PAIRS = [1.5, 5.6, 9.8, 14, 18.6] as const;

/** How high the seabed is under a spot on the jetty. */
const bedUnder = (along: number, across: number): number =>
  heightAt(onJetty(along / METRES_PER_UNIT, across / METRES_PER_UNIT));

export const buildJetty = (site: Site): void => {
  const piece = createPiece();

  const planks = Math.floor((LENGTH - START) / (PLANK + PLANK_GAP));

  for (let index = 0; index < planks; index += 1) {
    const colour = blend(TIMBER, TIMBER_PALE, hashUnit(index, 41) * 0.5);
    box(
      piece.solid,
      [START + index * (PLANK + PLANK_GAP) + PLANK / 2, DECK - PLANK_THICK, 0],
      [PLANK, PLANK_THICK, HALF_WIDTH * 2 + (hashUnit(index, 43) - 0.5) * 0.1],
      { side: shade(colour, 0.84), top: colour }
    );
  }

  for (const side of [-1, 1]) {
    const z = side * (HALF_WIDTH - 0.3);
    beam(
      piece.solid,
      [START - 0.1, DECK - PLANK_THICK - 0.1, z],
      [LENGTH, DECK - PLANK_THICK - 0.1, z],
      0.2,
      TIMBER_DARK
    );
  }

  for (const [pair, along] of POST_PAIRS.entries()) {
    for (const side of [-1, 1]) {
      const z = side * (HALF_WIDTH + POST_WIDTH / 2 - 0.04);
      const foot = Math.min(DECK - 0.3, bedUnder(along, z)) - 0.4;
      post(
        piece.solid,
        [along, foot, z],
        [POST_WIDTH, DECK + POST_RISE - foot],
        0,
        pair * 2 + side
      );
    }

    beam(
      piece.solid,
      [along, DECK - PLANK_THICK - 0.28, -HALF_WIDTH],
      [along, DECK - PLANK_THICK - 0.28, HALF_WIDTH],
      0.16,
      TIMBER_DARK
    );
  }

  // A tall post at the far end, with a lantern for the ferry to find.
  const end = POST_PAIRS.at(-1) ?? LENGTH;
  const corner = HALF_WIDTH + POST_WIDTH / 2 - 0.04;
  beam(
    piece.solid,
    [end, DECK + POST_RISE - 0.1, corner],
    [end, DECK + 2.5, corner],
    [0.16, 0.12],
    TIMBER
  );
  beam(
    piece.solid,
    [end, DECK + 2.4, corner + 0.1],
    [end, DECK + 2.4, corner - 0.6],
    0.08,
    TIMBER_DARK
  );
  lantern(piece, [end, DECK + 2.36, corner - 0.5], 1.2);

  // A crate somebody left.
  box(
    piece.solid,
    [LENGTH - 1.5, DECK, -HALF_WIDTH + 0.5],
    [0.55, 0.42, 0.55],
    {
      side: TIMBER_PALE,
      top: shade(TIMBER_PALE, 1.05),
    }
  );

  const origin = toGround(onJetty(0, 0));
  setDown(site, piece, [origin.x, 0, origin.z], -JETTY.angle);
};
