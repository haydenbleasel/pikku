import { describe, expect, it } from "bun:test";

import { Color, Matrix4, MeshLambertMaterial, Texture, Vector3 } from "three";
import type { BufferGeometry, IUniform } from "three";

import {
  POOL_LEVEL,
  TIDE_REACH,
  createGround,
} from "../../../src/client/scene/ground.ts";
import {
  METRES_PER_UNIT,
  POOL,
  toGround,
} from "../../../src/client/scene/island.ts";
import { lightAt } from "../../../src/client/scene/light.ts";
import { CARD_TIME_SECONDS } from "../../../src/client/scene/maths.ts";
import type { Mirror } from "../../../src/client/scene/mirror.ts";
import {
  POOL_WATER,
  SEA,
  SEA_DEEP,
  SEA_SHALLOW,
} from "../../../src/client/scene/palette.ts";
import type { Rgb } from "../../../src/client/scene/palette.ts";
import { createWater } from "../../../src/client/scene/water.ts";
import type { Tide } from "../../../src/client/scene/water.ts";
import { compiled } from "./compiled.ts";

/** How many squares the sea is across, and how far out it runs, in metres. */
const SQUARES = 150;
const HORIZON = 2730;

/** How many slices the pool is cut into. */
const SLICES = 14;

/** How deep the water is at its mid colour, and where it is at its deepest. */
const MID_DEPTH = 1.4;
const DEEP_DEPTH = 4.5;

/** How far out a number may be once the graphics card's copy is read back. */
const ROUNDING = 1e-3;

/** A mirror for the sea to show, and what has been asked of it. */
interface Glass {
  mirror: Mirror;
  asked: string[];
}

/**
 * A mirror with nothing drawn in it. The sea takes its picture and where
 * each point is in that picture, and whoever owns the mirror does the rest.
 */
const glass = (): Glass => {
  const asked: string[] = [];

  return {
    asked,
    mirror: {
      dispose: () => {
        asked.push("dispose");
      },
      draw: () => {
        asked.push("draw");
      },
      matrix: new Matrix4(),
      resize: () => {
        asked.push("resize");
      },
      texture: new Texture(),
    },
  };
};

/** The middle of a fine day, at the middle of the tide. */
const NOON: Tide = {
  dark: 0,
  glint: [0.7, 0.66, 0.6],
  level: 0,
  seconds: 12,
  shine: 0.5,
  towardsSun: lightAt(12, "clear").towardsSun,
};

const isNumber = (value: unknown): value is number => typeof value === "number";

/** What a program is told, where that is a number. */
const told = (uniform: IUniform | undefined): number => {
  const value: unknown = uniform?.value;

  return isNumber(value) ? value : Number.NaN;
};

/** What a program is told, where that is a colour or a way to somewhere. */
const toldThree = (uniform: IUniform | undefined): number[] => {
  const value: unknown = uniform?.value;

  return value instanceof Color || value instanceof Vector3
    ? value.toArray()
    : [];
};

/** What a form keeps under a name, a row to each corner. */
const rowsOf = (geometry: BufferGeometry, name: string): number[][] => {
  const held = geometry.getAttribute(name);
  const rows: number[][] = [];

  for (let index = 0; index < held.count; index += 1) {
    const row: number[] = [];

    for (let part = 0; part < held.itemSize; part += 1) {
      row.push(held.getComponent(index, part));
    }

    rows.push(row);
  }

  return rows;
};

/** Numbers as the graphics card keeps them, for telling one row from another. */
const kept = (numbers: readonly number[]): string =>
  numbers.map((number) => Math.fround(number)).join(",");

/** The rows that differ from one another, each once. */
const distinct = (rows: readonly (readonly number[])[]): string[] => [
  ...new Set(rows.map((row) => kept(row))),
];

/** A number as it is written out for the graphics card, to four places. */
const written = (value: number): string => value.toFixed(4);

/** A colour as it is written out for the graphics card. */
const colourWritten = (colour: Rgb): string =>
  `vec3(${colour.map((part) => written(part)).join(", ")})`;

const ground = createGround();

describe("the sea", () => {
  const { sea } = createWater(ground, glass().mirror);
  const corners = rowsOf(sea.geometry, "position");
  const depths = rowsOf(sea.geometry, "depth").flat();
  const colours = rowsOf(sea.geometry, "color");

  it("is one flat sheet of 150 squares each way, two triangles to a square", () => {
    expect(corners).toHaveLength((SQUARES + 1) ** 2);
    expect(sea.geometry.getIndex()?.count).toBe(SQUARES * SQUARES * 6);
    expect(distinct(corners.map(([, up = 0]) => [up]))).toStrictEqual(["0"]);
    expect(distinct(rowsOf(sea.geometry, "normal"))).toStrictEqual(["0,1,0"]);
  });

  it("runs out to the horizon on every side of the island", () => {
    expect(corners.at(0)).toStrictEqual([-HORIZON, 0, -HORIZON]);
    expect(corners.at(SQUARES)).toStrictEqual([HORIZON, 0, -HORIZON]);
    expect(corners.at(-1)).toStrictEqual([HORIZON, 0, HORIZON]);
    // The island is in the middle of it: halfway down, and halfway along.
    expect(corners.at((SQUARES / 2) * (SQUARES + 2))).toStrictEqual([0, 0, 0]);
  });

  it("is cut fine about the island, and ever coarser the further out it goes", () => {
    const easts = corners.slice(0, SQUARES + 1).map(([east = 0]) => east);

    const widths = easts
      .slice(1)
      .map((east, index) => east - (easts[index] ?? 0));

    const outward = widths.slice(SQUARES / 2);

    const narrowing = outward.filter(
      (width, index) => width < (outward[index - 1] ?? 0)
    );

    expect(outward.at(0)).toBeLessThan(2);
    expect(outward.at(-1)).toBeGreaterThan(200);
    expect(narrowing).toHaveLength(0);
    // And it is the same to the west as to the east.
    expect(widths.at(0)).toBe(outward.at(-1));
  });

  it("knows how deep the water is under every corner, from the ground itself", () => {
    const astray = corners.filter(
      ([east = 0, , south = 0], index) =>
        Math.abs((depths[index] ?? 0) + ground.heightAt(east, south)) > ROUNDING
    );

    expect(depths).toHaveLength(corners.length);
    expect(astray).toHaveLength(0);
    expect(Math.max(...depths)).toBe(5);
    // The island stands out of it, which is a depth of less than nothing.
    expect(Math.min(...depths)).toBeLessThan(-TIDE_REACH);
  });

  it("is pale and easy to see through in the shallows, and hides its bed out deep", () => {
    const shallows = colours.filter((_, index) => (depths[index] ?? 0) <= 0);

    const deeps = colours.filter(
      (_, index) => (depths[index] ?? 0) >= DEEP_DEPTH
    );

    expect(shallows.length).toBeGreaterThan(0);
    expect(distinct(shallows)).toStrictEqual([kept([...SEA_SHALLOW, 0.5])]);
    expect(deeps.length).toBeGreaterThan(0);
    expect(distinct(deeps)).toStrictEqual([kept([...SEA_DEEP, 1])]);
  });

  it("is its mid colour where the water is a little under a metre and a half deep", () => {
    const [nearest] = depths
      .map((depth, index) => ({
        colour: colours[index] ?? [],
        off: Math.abs(depth - MID_DEPTH),
      }))
      .toSorted((a, b) => a.off - b.off);

    const [red = 0, green = 0, blue = 0, thick = 0] = nearest?.colour ?? [];

    expect(nearest?.off).toBeLessThan(0.03);
    expect(red).toBeCloseTo(SEA[0], 3);
    expect(green).toBeCloseTo(SEA[1], 3);
    expect(blue).toBeCloseTo(SEA[2], 3);
    expect(thick).toBeCloseTo(0.78, 3);
  });

  it("hides more of its bed the deeper the water is over it", () => {
    const byDepth = depths
      .map((depth, index) => ({ depth, thick: colours[index]?.[3] ?? 0 }))
      .toSorted((a, b) => a.depth - b.depth);

    const thinning = byDepth.filter(
      (corner, index) =>
        corner.thick < (byDepth[index - 1]?.thick ?? 0) - ROUNDING
    );

    expect(thinning).toHaveLength(0);
    expect(byDepth.at(0)?.thick).toBe(0.5);
    expect(byDepth.at(-1)?.thick).toBe(1);
  });

  it("is a matte sheet of flat facets, seen through and coloured corner by corner", () => {
    expect(sea.material).toBeInstanceOf(MeshLambertMaterial);
    expect(sea.material.flatShading).toBeTruthy();
    expect(sea.material.transparent).toBeTruthy();
    expect(sea.material.vertexColors).toBeTruthy();
  });

  it("takes shadows, and is drawn late without hiding the fish that come after it", () => {
    expect(sea.receiveShadow).toBeTruthy();
    expect(sea.renderOrder).toBe(1);
    expect(sea.material.depthWrite).toBeFalsy();
  });
});

describe("the pool at the Soak", () => {
  const { pool } = createWater(ground, glass().mirror);
  const middle = toGround(POOL);
  const corners = rowsOf(pool.geometry, "position");
  const colours = rowsOf(pool.geometry, "color");

  it("is fourteen slices about the middle of the pool, level with its water", () => {
    const hubs = corners.filter((_, index) => index % 3 === 0);

    expect(corners).toHaveLength(SLICES * 3);
    expect(distinct(hubs)).toStrictEqual([
      kept([middle.x, POOL_LEVEL, middle.z]),
    ]);
    expect(distinct(corners.map(([, up = 0]) => [up]))).toStrictEqual([
      kept([POOL_LEVEL]),
    ]);
    expect(distinct(rowsOf(pool.geometry, "normal"))).toStrictEqual(["0,1,0"]);
  });

  it("reaches just past the rim of the pool, all the way round", () => {
    const rims = corners.filter((_, index) => index % 3 !== 0);

    const reaches = rims.map(([east = 0, , south = 0]) =>
      Math.hypot(
        (east - middle.x) / (POOL.radiusX * METRES_PER_UNIT),
        (south - middle.z) / (POOL.radiusY * METRES_PER_UNIT)
      )
    );

    expect(Math.min(...reaches)).toBeCloseTo(1.05, 4);
    expect(Math.max(...reaches)).toBeCloseTo(1.05, 4);
    // Each slice ends where the next begins, and the last where the first did.
    expect(distinct(rims)).toHaveLength(SLICES);
  });

  it("hides most of its bed in the middle, and little of it at the edge", () => {
    const hubs = colours.filter((_, index) => index % 3 === 0);
    const rims = colours.filter((_, index) => index % 3 !== 0);

    expect(distinct(hubs)).toStrictEqual([kept([...POOL_WATER, 0.78])]);
    expect(distinct(rims)).toStrictEqual([kept([...SEA_SHALLOW, 0.3])]);
  });

  it("is a sheet like the sea's, that takes shadows and is drawn as late", () => {
    expect(pool.material).toBeInstanceOf(MeshLambertMaterial);
    expect(pool.material.flatShading).toBeTruthy();
    expect(pool.material.transparent).toBeTruthy();
    expect(pool.material.vertexColors).toBeTruthy();
    expect([pool.receiveShadow, pool.renderOrder]).toStrictEqual([true, 1]);
  });
});

describe("what the water has the graphics card do", () => {
  const { mirror } = glass();
  const water = createWater(ground, mirror);
  const sea = compiled(water.sea.material);
  const pool = compiled(water.pool.material);

  it("lifts every corner of the sea and of the pool on a slow swell", () => {
    const lifted = "transformed.y += swell(position.xz);";

    expect(sea.vertexShader.indexOf(lifted)).toBeGreaterThan(
      sea.vertexShader.indexOf("#include <begin_vertex>")
    );
    expect(sea.vertexShader.indexOf("float swell(vec2 at)")).toBeGreaterThan(
      sea.vertexShader.indexOf("#include <common>")
    );
    expect(pool.vertexShader.indexOf(lifted)).toBeGreaterThan(
      pool.vertexShader.indexOf("#include <begin_vertex>")
    );
    expect(pool.vertexShader.indexOf("float swell(vec2 at)")).toBeGreaterThan(
      pool.vertexShader.indexOf("#include <common>")
    );
  });

  it("works the sea's colour and its foam out afresh from how deep the tide has it", () => {
    expect(sea.vertexShader).toContain("attribute float depth;");
    expect(
      sea.vertexShader.indexOf("vColor = seaAt(depth + uTide);")
    ).toBeGreaterThan(sea.vertexShader.indexOf("#include <color_vertex>"));
    expect(sea.vertexShader).toContain("vShore = shoreAt(depth + uTide);");
  });

  it("does that sum with the depths and the colours the sea was built with", () => {
    const { vertexShader } = sea;
    const between = written(DEEP_DEPTH - MID_DEPTH);

    const shallows = vertexShader.indexOf(
      `mix(${colourWritten(SEA_SHALLOW)}, ${colourWritten(SEA)}, mid)`
    );

    expect(vertexShader).toContain(
      `float mid = eased(deepness / ${written(MID_DEPTH)});`
    );
    expect(vertexShader).toContain(
      `(deepness - ${written(MID_DEPTH)}) / ${between}`
    );
    expect(shallows).toBeGreaterThan(0);
    // The deep colour is mixed in over the other two.
    expect(vertexShader.indexOf(colourWritten(SEA_DEEP))).toBeGreaterThan(
      shallows
    );
    expect(vertexShader).toContain(
      "vec4(colour, 0.5 + 0.28 * mid + 0.22 * deep)"
    );
  });

  it("foams white where the water is shallowest, out to a little over a metre deep", () => {
    const { fragmentShader } = sea;
    const foamed = "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), foam";

    expect(sea.vertexShader).toContain(
      `return 1.0 - eased(deepness / ${written(1.1)});`
    );
    expect(fragmentShader.indexOf(foamed)).toBeGreaterThan(
      fragmentShader.indexOf("#include <color_fragment>")
    );
    // The foam is lit and shadowed like the water it lies on.
    expect(fragmentShader.indexOf(foamed)).toBeLessThan(
      fragmentShader.indexOf("#include <lights_lambert_fragment>")
    );
  });

  it("glitters under the sun, then shows what stands over it, and is drawn", () => {
    const { fragmentShader } = sea;
    const lit = fragmentShader.indexOf("vec3 outgoingLight =");
    const glittered = fragmentShader.indexOf("outgoingLight += uGlint * glint");
    const mirrored = fragmentShader.indexOf("texture2DProj(");
    const drawn = fragmentShader.indexOf("#include <opaque_fragment>");

    expect(lit).toBeGreaterThan(0);
    expect(glittered).toBeGreaterThan(lit);
    expect(mirrored).toBeGreaterThan(glittered);
    expect(drawn).toBeGreaterThan(mirrored);
    expect(fragmentShader.lastIndexOf("#include <opaque_fragment>")).toBe(
      drawn
    );
  });

  it("gives the sea the mirror's own picture, and where each corner is in it", () => {
    expect(Object.keys(sea.uniforms).toSorted()).toStrictEqual([
      "uGlint",
      "uMirror",
      "uMirrorMatrix",
      "uShine",
      "uSunWay",
      "uTide",
      "uTime",
    ]);
    expect(sea.uniforms.uMirror?.value).toBe(mirror.texture);
    expect(sea.uniforms.uMirrorMatrix?.value).toBe(mirror.matrix);
    // A corner is where it lies at rest in the picture, whatever the swell.
    expect(
      sea.vertexShader.indexOf(
        "vMirror = uMirrorMatrix * modelMatrix * vec4(position, 1.0);"
      )
    ).toBeGreaterThan(sea.vertexShader.indexOf("#include <begin_vertex>"));
    expect(sea.fragmentShader).toContain("uniform sampler2D uMirror;");
  });

  it("gives the pool the swell and the glitter, and no shore, tide or mirror", () => {
    expect(Object.keys(pool.uniforms).toSorted()).toStrictEqual([
      "uGlint",
      "uSunWay",
      "uTime",
    ]);
    expect(pool.vertexShader).toContain("vShore = 0.0;");
    expect(pool.vertexShader).not.toContain("uTide");
    expect(pool.fragmentShader).toContain("outgoingLight += uGlint * glint");
    expect(pool.fragmentShader).not.toContain("uMirror");
  });

  it("has the sea and the pool compiled apart, though one piece of code builds both", () => {
    const other = createWater(ground, glass().mirror);

    expect(water.sea.material.customProgramCacheKey()).toBe("sea");
    expect(water.pool.material.customProgramCacheKey()).toBe("pool");
    expect(other.sea.material.customProgramCacheKey()).toBe("sea");
  });
});

describe("the water through the tide and the day", () => {
  it("is still, unlit by any glitter and shows nothing until it is first told", () => {
    const water = createWater(ground, glass().mirror);
    const { uniforms } = compiled(water.sea.material);

    expect([told(uniforms.uTime), told(uniforms.uTide)]).toStrictEqual([0, 0]);
    expect(told(uniforms.uShine)).toBe(0);
    expect(toldThree(uniforms.uGlint)).toStrictEqual([0, 0, 0]);
    expect(water.sea.position.y).toBe(0);
  });

  it("rises and falls with the tide, and the pool stays where it is", () => {
    const water = createWater(ground, glass().mirror);
    const { uniforms } = compiled(water.sea.material);
    water.update({ ...NOON, level: TIDE_REACH });
    const high = [water.sea.position.y, told(uniforms.uTide)];
    water.update({ ...NOON, level: -TIDE_REACH });

    expect(high).toStrictEqual([TIDE_REACH, TIDE_REACH]);
    expect(water.sea.position.y).toBe(-TIDE_REACH);
    // The card is told too, for the colours and the foam to go with it.
    expect(told(uniforms.uTide)).toBe(-TIDE_REACH);
    expect(water.pool.position.y).toBe(0);
  });

  it("swells on with the scene's clock, the sea and the pool as one", () => {
    const water = createWater(ground, glass().mirror);
    const sea = compiled(water.sea.material).uniforms;
    const pool = compiled(water.pool.material).uniforms;
    water.update({ ...NOON, seconds: 3 });
    const before = told(sea.uTime);
    water.update({ ...NOON, seconds: 12.5 });

    expect(before).toBe(3);
    expect(told(sea.uTime)).toBe(12.5);
    expect(pool.uTime).toBe(sea.uTime);
  });

  it("swells by a time that begins again on a page left open", () => {
    const water = createWater(ground, glass().mirror);
    const sea = compiled(water.sea.material).uniforms;
    water.update({ ...NOON, seconds: CARD_TIME_SECONDS * 3 + 12.5 });

    expect(told(sea.uTime)).toBe(12.5);
  });

  it("is its own colours by day, and keeps more of its blue than its red after dark", () => {
    const water = createWater(ground, glass().mirror);
    water.update(NOON);
    const byDay = water.sea.material.color.toArray();
    water.update({ ...NOON, dark: 1 });
    const afterDark = water.sea.material.color.toArray();
    const [red, green, blue] = afterDark;

    expect(byDay).toStrictEqual([1, 1, 1]);
    expect(red).toBeCloseTo(0.4, 10);
    expect(green).toBeCloseTo(0.5, 10);
    expect(blue).toBeCloseTo(0.74, 10);
    expect(water.pool.material.color.toArray()).toStrictEqual(afterDark);
  });

  it("dulls a little at a time as the lamps come up, and clears again by morning", () => {
    const water = createWater(ground, glass().mirror);
    water.update({ ...NOON, dark: 0.5 });
    const [red, green, blue] = water.sea.material.color.toArray();
    water.update({ ...NOON, dark: 0 });

    expect(red).toBeCloseTo(0.7, 10);
    expect(green).toBeCloseTo(0.75, 10);
    expect(blue).toBeCloseTo(0.87, 10);
    expect(water.sea.material.color.toArray()).toStrictEqual([1, 1, 1]);
    expect(water.pool.material.color.toArray()).toStrictEqual([1, 1, 1]);
  });

  it("shows as much of what stands over it as it is told to, and no more", () => {
    const water = createWater(ground, glass().mirror);
    const { uniforms } = compiled(water.sea.material);
    water.update({ ...NOON, shine: 0.5 });
    const shining = told(uniforms.uShine);
    water.update({ ...NOON, shine: 0 });

    expect(shining).toBe(0.5);
    expect(told(uniforms.uShine)).toBe(0);
  });

  it("glitters the way the sun is, in the colour it is given", () => {
    const water = createWater(ground, glass().mirror);
    const sea = compiled(water.sea.material).uniforms;
    const pool = compiled(water.pool.material).uniforms;
    const morning = lightAt(8, "clear");
    water.update({
      ...NOON,
      glint: morning.sun,
      towardsSun: morning.towardsSun,
    });

    expect(toldThree(sea.uSunWay)).toStrictEqual([...morning.towardsSun]);
    expect(toldThree(sea.uGlint)).toStrictEqual([...morning.sun]);
    expect(pool.uSunWay).toBe(sea.uSunWay);
    expect(pool.uGlint).toBe(sea.uGlint);
  });

  it("stops glittering when it is given no colour to glitter in, as after dark", () => {
    const water = createWater(ground, glass().mirror);
    const { uniforms } = compiled(water.sea.material);
    water.update(NOON);
    const byDay = toldThree(uniforms.uGlint);
    water.update({ ...NOON, dark: 1, glint: [0, 0, 0] });

    expect(byDay).toStrictEqual([...NOON.glint]);
    expect(toldThree(uniforms.uGlint)).toStrictEqual([0, 0, 0]);
  });

  it("leaves the mirror to be drawn, sized and let go of by whoever owns it", () => {
    const { asked, mirror } = glass();
    const water = createWater(ground, mirror);
    const { uniforms } = compiled(water.sea.material);
    water.update(NOON);
    water.update({ ...NOON, level: TIDE_REACH, seconds: 13 });

    expect(asked).toStrictEqual([]);
    expect(uniforms.uMirror?.value).toBe(mirror.texture);
  });
});
