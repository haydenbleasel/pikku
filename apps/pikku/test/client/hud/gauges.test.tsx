import { describe, expect, it } from "bun:test";

import { Frown, Laugh, Meh, Smile } from "lucide-react";

import { Gauges } from "../../../src/client/hud/gauges.tsx";
import type { Needs } from "../../../src/world/needs.ts";
import { draw, withPage } from "../page.ts";
import { found, named, strokesOf, wordsOf } from "./on-the-page.ts";

withPage();

/** A Pikku that is well fed and rested, a little bored and rather lonely. */
const NEEDS: Needs = {
  belly: 0.72,
  comfort: 0.55,
  curiosity: 0.4,
  rest: 1,
  social: 0.2,
};

/** What a ring says of itself to a screen reader: its name and how full. */
const read = (ring: Element): string =>
  `${ring.getAttribute("aria-label")}: ${ring.getAttribute("aria-valuetext")}`;

/** What each ring in a row says of itself, in the order they are drawn. */
const rings = (within: ParentNode, row: string): string[] =>
  [...named(within, row).querySelectorAll("meter")].map(read);

/** The part of a ring that is filled in, by the name of the ring. */
const arcOf = (within: ParentNode, name: string): SVGElement =>
  found(
    named(within, name).parentElement?.querySelector<SVGElement>(
      "circle[stroke-dasharray]"
    )
  );

/**
 * How an arc is marked. The stylesheet draws it in jade unless it is marked,
 * in amber where it is marked as middling and in red where it is as low.
 */
const marksOf = ({ dataset }: SVGElement) => ({
  low: dataset.low !== undefined,
  middling: dataset.middling !== undefined,
});

/** The face in the mood's ring when Pikku's mood is this. */
const faceAt = async (mood: number): Promise<string> => {
  const within = await draw(<Gauges energy={0} mood={mood} needs={NEEDS} />);
  const ring = found(named(within, "Mood").parentElement);

  // The ring itself is drawn first, and what is printed in it after.
  return found([...ring.querySelectorAll("svg")].at(-1)).innerHTML;
};

describe("the rings along the bottom", () => {
  it("has one for each of Pikku's five needs, saying how full it is", async () => {
    const within = await draw(<Gauges energy={0} mood={0} needs={NEEDS} />);

    expect(rings(within, "Needs")).toStrictEqual([
      "Belly: 72%",
      "Rest: 100%",
      "Social: 20%",
      "Curiosity: 40%",
      "Comfort: 55%",
    ]);
  });

  it("has one each for mood and energy, which are given in words", async () => {
    const within = await draw(
      <Gauges energy={-0.6} mood={0.5} needs={NEEDS} />
    );

    expect(rings(within, "Feelings")).toStrictEqual([
      "Mood: Cheerful",
      "Energy: Worn out",
    ]);
  });

  it("names each ring for whoever points at it", async () => {
    const within = await draw(<Gauges energy={0.3} mood={0.5} needs={NEEDS} />);

    expect(wordsOf(within, "p")).toStrictEqual([
      "Belly · 72%",
      "Rest · 100%",
      "Social · 20%",
      "Curiosity · 40%",
      "Comfort · 55%",
      "Mood · Cheerful",
      "Energy · Lively",
    ]);
  });

  it("fills a ring as far as the need is met, and a feeling from its worst", async () => {
    const within = await draw(<Gauges energy={-1} mood={0.5} needs={NEEDS} />);

    expect(named(within, "Belly").getAttribute("value")).toBe("72");
    expect(arcOf(within, "Belly").getAttribute("stroke-dasharray")).toBe(
      "72 100"
    );
    expect(arcOf(within, "Mood").getAttribute("stroke-dasharray")).toBe(
      "75 100"
    );
    expect(arcOf(within, "Energy").getAttribute("stroke-dasharray")).toBe(
      "0 100"
    );
  });

  it("is jade while all is well, amber once a need weighs and red when it presses", async () => {
    const within = await draw(<Gauges energy={0} mood={0} needs={NEEDS} />);
    const well = arcOf(within, "Belly");
    const weighing = arcOf(within, "Curiosity");
    const pressing = arcOf(within, "Social");

    expect(marksOf(well)).toStrictEqual({ low: false, middling: false });
    expect(marksOf(weighing)).toStrictEqual({ low: false, middling: true });
    expect(marksOf(pressing)).toStrictEqual({ low: true, middling: false });
  });

  it("wears a face to match Pikku's mood", async () => {
    const delighted = await faceAt(0.8);
    const content = await faceAt(0.2);
    const flat = await faceAt(0);
    const glum = await faceAt(-0.4);

    expect(delighted).toBe(await strokesOf(Laugh));
    expect(content).toBe(await strokesOf(Smile));
    expect(flat).toBe(await strokesOf(Meh));
    expect(glum).toBe(await strokesOf(Frown));
  });
});
