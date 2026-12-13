import { describe, expect, it } from "bun:test";

import { ShaderMaterial } from "three";
import type { BufferGeometry } from "three";

import { BED_AT } from "../../../src/client/scene/bed.ts";
import { FURTHEST, USUAL } from "../../../src/client/scene/camera.ts";
import { createGround } from "../../../src/client/scene/ground.ts";
import {
  METRES_PER_UNIT,
  toGround,
  toMap,
} from "../../../src/client/scene/island.ts";
import {
  BENCH_AT,
  CAFE_TABLE_AT,
  COMPUTER_AT,
  PARASOL,
  RADIO_AT,
  SHELTER,
  SPOTS,
} from "../../../src/client/scene/layout.ts";
import {
  createRain,
  isUnderRoof,
  rainDrawnFrom,
  streaksOn,
} from "../../../src/client/scene/rain.ts";
import type {
  Drawn,
  Falling,
  Rain,
  Streak,
} from "../../../src/client/scene/rain.ts";
import { MAP_HEIGHT, MAP_WIDTH, PLACES } from "../../../src/world/map.ts";

const ground = createGround();
const streaks = streaksOn(ground);

/** How wide a square of the map is, for counting the rain in it. */
const SQUARE = 50;

/** A wet hour and a dry one, with the camera where it is left alone. */
const WET: Falling = { distance: USUAL, seconds: 0, weather: "rain" };
const DRY: Falling = { distance: USUAL, seconds: 0, weather: "clear" };

/** Rain that has been falling since the clock began. */
const raining = (): Rain => {
  const rain = createRain(ground);
  rain.update(WET);

  return rain;
};

/** What the rain is drawn with. */
const shaderOf = (rain: Rain): ShaderMaterial => {
  const { material } = rain.lines;

  return material instanceof ShaderMaterial ? material : new ShaderMaterial();
};

const isNumber = (value: unknown): value is number => typeof value === "number";

/** What the rain's shader is told of one thing, by its name there. */
const told = (rain: Rain, name: string): number => {
  const value: unknown = shaderOf(rain).uniforms[name]?.value;

  return isNumber(value) ? value : Number.NaN;
};

/** How the rain's shader is told to draw it. */
const drawnBy = (rain: Rain): Drawn => ({
  gone: told(rain, "uGone"),
  kept: told(rain, "uKept"),
  stretch: told(rain, "uStretch"),
  thin: told(rain, "uThin"),
});

/** One end of a streak as it is handed to be drawn. */
interface End {
  at: readonly [number, number, number];
  phase: number;
  rank: number;
  /** Nothing at the foot of a streak, and 1 at its head. */
  head: number;
}

const endOf = (geometry: BufferGeometry, index: number): End => {
  const feet = geometry.getAttribute("position");

  return {
    at: [feet.getX(index), feet.getY(index), feet.getZ(index)],
    head: geometry.getAttribute("aHead").getX(index),
    phase: geometry.getAttribute("aPhase").getX(index),
    rank: geometry.getAttribute("aRank").getX(index),
  };
};

/** Whether an end is its streak's own, which end of it being as given. */
const isEndOf = (end: End, streak: Streak, head: number): boolean =>
  end.at[0] === Math.fround(streak.x) &&
  end.at[1] === Math.fround(streak.foot) &&
  end.at[2] === Math.fround(streak.z) &&
  end.phase === Math.fround(streak.phase) &&
  end.rank === Math.fround(streak.rank) &&
  end.head === head;

describe("where the rain falls", () => {
  it("falls on every part of the island at once", () => {
    const counts = new Map<string, number>();

    for (const streak of streaks) {
      const { x, y } = toMap(streak.x, streak.z);
      const square = `${Math.floor(x / SQUARE)},${Math.floor(y / SQUARE)}`;
      counts.set(square, (counts.get(square) ?? 0) + 1);
    }

    const dry: string[] = [];

    for (let column = 0; column < MAP_WIDTH / SQUARE; column += 1) {
      for (let row = 0; row < MAP_HEIGHT / SQUARE; row += 1) {
        if ((counts.get(`${column},${row}`) ?? 0) < 40) {
          dry.push(`${column},${row}`);
        }
      }
    }

    expect(dry).toStrictEqual([]);
  });

  it("falls near every place, however far it is from the rest", () => {
    const far = Object.values(PLACES).filter((place) => {
      const at = toGround(place);

      return !streaks.some(
        (streak) => Math.hypot(streak.x - at.x, streak.z - at.z) < 2
      );
    });

    expect(far).toStrictEqual([]);
  });

  it("comes down on the ground, and on the sea out past the shore", () => {
    const adrift = streaks.filter(
      (streak) =>
        Math.abs(
          streak.foot - Math.max(0, ground.heightAt(streak.x, streak.z))
        ) > 0.001
    );

    const outAtSea = streaks.filter(
      (streak) => toMap(streak.x, streak.z).x < 0
    );

    expect(adrift).toStrictEqual([]);
    expect(outAtSea.length).toBeGreaterThan(100);
    expect(outAtSea.every((streak) => streak.foot === 0)).toBeTruthy();
  });

  it("keeps off what has a roof over it", () => {
    const indoors = streaks.filter((streak) =>
      isUnderRoof(toMap(streak.x, streak.z))
    );

    expect(indoors).toStrictEqual([]);
    expect(isUnderRoof(PLACES.soak)).toBeFalsy();
    expect(isUnderRoof(PLACES.cafe)).toBeFalsy();
  });

  it("counts the bench, the counter and the computer as under a roof", () => {
    expect(isUnderRoof(BENCH_AT)).toBeTruthy();
    expect(isUnderRoof(COMPUTER_AT)).toBeTruthy();
    expect(isUnderRoof(RADIO_AT)).toBeTruthy();
    expect(SPOTS.browsing && isUnderRoof(SPOTS.browsing.at)).toBeTruthy();
    expect(SPOTS.making && isUnderRoof(SPOTS.making.at)).toBeTruthy();
  });

  it("counts what is under the shelter and the two parasols as under a roof", () => {
    expect(isUnderRoof(SHELTER.at)).toBeTruthy();
    expect(isUnderRoof(CAFE_TABLE_AT)).toBeTruthy();
    expect(isUnderRoof(PARASOL.at)).toBeTruthy();
    expect(isUnderRoof(PLACES.lookout)).toBeFalsy();
    expect(isUnderRoof(PLACES.cove)).toBeFalsy();
  });

  it("counts the bed in the Hollow as under the tarp, and the track as not", () => {
    expect(isUnderRoof(BED_AT)).toBeTruthy();
    expect(SPOTS.sleeping && isUnderRoof(SPOTS.sleeping.at)).toBeTruthy();
    expect(isUnderRoof(PLACES.hollow)).toBeFalsy();
  });
});

describe("how much of the rain is drawn", () => {
  it("draws all of it near the camera when the camera is in close", () => {
    const drawn = rainDrawnFrom(USUAL);

    expect(drawn.kept).toBe(1);
    expect(drawn.stretch).toBe(1);
    expect(drawn.thin).toBeGreaterThan(USUAL * 3);
    expect(drawn.gone).toBeGreaterThan(drawn.thin);
  });

  it("draws it over the whole island when the camera is pulled right back", () => {
    const drawn = rainDrawnFrom(FURTHEST);
    const across = Math.hypot(MAP_WIDTH, MAP_HEIGHT) * METRES_PER_UNIT;

    expect(drawn.thin).toBeGreaterThan(FURTHEST + across);
    expect(drawn.kept).toBeGreaterThan(0.1);
    expect(drawn.kept).toBeLessThan(0.5);
    expect(drawn.stretch).toBeGreaterThan(1);
  });

  it("never draws more of it, or shorter, as the camera pulls back", () => {
    const steps = [3, 6.5, 12, 30, 45, 80, 140, 215].map((distance) =>
      rainDrawnFrom(distance)
    );

    for (const [index, drawn] of steps.entries()) {
      const before = steps[index - 1];

      expect(drawn.kept).toBeLessThanOrEqual(before?.kept ?? 1);
      expect(drawn.stretch).toBeGreaterThanOrEqual(before?.stretch ?? 1);
      expect(drawn.thin).toBeGreaterThanOrEqual(before?.thin ?? 0);
    }
  });
});

describe("the rain as it is drawn", () => {
  it("is neither shown nor worked out until it rains", () => {
    const rain = createRain(ground);
    const unasked = rain.lines.visible;
    rain.update(DRY);

    expect(unasked).toBeFalsy();
    expect(rain.lines.visible).toBeFalsy();
    expect(rain.lines.geometry.hasAttribute("position")).toBeFalsy();
  });

  it("has two ends to every streak, both at its foot until they are drawn", () => {
    const { geometry, visible } = raining().lines;

    const astray = streaks.filter(
      (streak, index) =>
        !(
          isEndOf(endOf(geometry, index * 2), streak, 0) &&
          isEndOf(endOf(geometry, index * 2 + 1), streak, 1)
        )
    );

    expect(visible).toBeTruthy();
    expect(geometry.getAttribute("position").count).toBe(streaks.length * 2);
    expect(astray).toStrictEqual([]);
  });

  it("is worked out once, at the first rain, and kept for the next", () => {
    const rain = createRain(ground);
    const empty = rain.lines.geometry;
    let letGo = 0;

    empty.addEventListener("dispose", () => {
      letGo += 1;
    });
    rain.update(WET);
    const first = rain.lines.geometry;
    rain.update(DRY);
    rain.update(WET);

    expect(first).not.toBe(empty);
    expect(letGo).toBe(1);
    expect(rain.lines.geometry).toBe(first);
  });

  it("comes down over and over for as long as it rains", () => {
    const rain = raining();

    const fallen = Array.from({ length: 1000 }, (_, step) => {
      rain.update({ ...WET, seconds: step / 100 });

      return told(rain, "uFallen");
    });

    const landings = fallen.filter(
      (share, index) => share < (fallen[index - 1] ?? 0)
    );

    expect(fallen[0]).toBe(0);
    expect(Math.min(...fallen)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...fallen)).toBeLessThan(1);
    expect(Math.max(...fallen)).toBeGreaterThan(0.95);
    // A streak is under a second coming down: eleven land in ten seconds.
    expect(landings).toHaveLength(11);
  });

  it("is put away when the rain stops, where it had got to", () => {
    const rain = raining();
    rain.update({ ...WET, seconds: 0.3 });
    const fallen = told(rain, "uFallen");
    rain.update({ ...DRY, seconds: 0.5 });

    expect(fallen).toBeGreaterThan(0);
    expect(rain.lines.visible).toBeFalsy();
    expect(told(rain, "uFallen")).toBe(fallen);
  });

  it("is drawn as thin and as long as the camera's distance calls for", () => {
    const rain = raining();
    const close = drawnBy(rain);
    rain.update({ ...WET, distance: FURTHEST });
    const far = drawnBy(rain);

    expect(close).toStrictEqual(rainDrawnFrom(USUAL));
    expect(far).toStrictEqual(rainDrawnFrom(FURTHEST));
    expect(far.kept).toBeLessThan(close.kept);
    expect(far.stretch).toBeGreaterThan(close.stretch);
  });

  it("is drawn over the sea and through the mist, wherever the camera looks", () => {
    const rain = raining();
    const { lines } = rain;
    const shader = shaderOf(rain);

    expect(lines.renderOrder).toBeGreaterThan(0);
    // A streak is moved as it is drawn, so it is never left out for where it is.
    expect(lines.frustumCulled).toBeFalsy();
    expect(shader.transparent && !shader.depthWrite).toBeTruthy();
    expect(shader.fog).toBeTruthy();
    expect(Object.keys(shader.uniforms)).toContain("fogColor");
  });

  it("lets go of its streaks and of what it is drawn with when it is done with", () => {
    const rain = raining();
    const gone: string[] = [];

    rain.lines.geometry.addEventListener("dispose", () => {
      gone.push("streaks");
    });
    shaderOf(rain).addEventListener("dispose", () => {
      gone.push("shader");
    });
    rain.dispose();

    expect(gone).toStrictEqual(["streaks", "shader"]);
  });
});
