import { describe, expect, it } from "bun:test";

import { STILL, createSizing } from "../../../src/client/scene/sizing.ts";

/** A sixtieth of a second: the time from one frame to the next. */
const FRAME = 1 / 60;

describe("when the picture is made afresh for its canvas", () => {
  it("is as its first frame is drawn, and not again while nothing changes", () => {
    const sizing = createSizing();

    expect(sizing.due(0)).toBe("same");

    sizing.changed(1);

    expect(sizing.due(1)).toBe("remake");
    expect(sizing.due(1 + FRAME)).toBe("same");
    expect(sizing.due(1 + STILL)).toBe("same");
  });

  it("is once for the first size and once for the last, as a window's edge is dragged", () => {
    const sizing = createSizing();
    const did: string[] = [];

    // A second of dragging, with a new size at every frame.
    for (let frame = 0; frame < 60; frame += 1) {
      sizing.changed(10 + frame * FRAME);
      did.push(sizing.due(10 + frame * FRAME));
    }

    const stopped = 10 + 59 * FRAME;

    expect(did.filter((fitting) => fitting === "remake")).toHaveLength(1);
    expect(did[0]).toBe("remake");
    expect(did.slice(1).every((fitting) => fitting === "stretch")).toBeTruthy();
    // Then the edge is let go.
    expect(sizing.due(stopped + STILL / 2)).toBe("stretch");
    expect(sizing.due(stopped + STILL)).toBe("remake");
  });

  it("takes up a new size at once after a still spell, as when a window is made full", () => {
    const sizing = createSizing();
    sizing.changed(1);
    sizing.due(1);
    sizing.changed(1 + STILL * 2);

    expect(sizing.due(1 + STILL * 2)).toBe("remake");
  });

  it("is at once when it is to be drawn with more pixels or fewer", () => {
    const sizing = createSizing();
    sizing.changed(1);
    sizing.due(1);
    sizing.changed(1 + FRAME);

    expect(sizing.due(1 + FRAME)).toBe("stretch");

    sizing.press();

    expect(sizing.due(1 + 2 * FRAME)).toBe("remake");
    expect(sizing.due(1 + 3 * FRAME)).toBe("same");
  });
});
