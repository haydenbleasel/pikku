import { describe, expect, it } from "bun:test";

import { MeshLambertMaterial, ShaderLib, Vector2 } from "three";

import { grassMaterial } from "../../../src/client/scene/grass.ts";
import { CARD_TIME_SECONDS } from "../../../src/client/scene/maths.ts";
import { STRENGTH, createWind } from "../../../src/client/scene/wind.ts";
import type { Wind } from "../../../src/client/scene/wind.ts";
import type { Weather } from "../../../src/world/weather.ts";
import { compiled } from "./compiled.ts";

/** The wind as what sways in it is told of it. */
interface Blowing {
  /** The time its gusts go by, in seconds. */
  gust: number;
  /** How hard it blows, where 1 is a full breeze. */
  hard: number;
  /** The way it blows, as an angle on the map. */
  way: number;
}

const blowing = (wind: Wind): Blowing => {
  const { uniforms } = compiled(wind.sway(new MeshLambertMaterial()));
  const breeze = new Vector2().copy(uniforms.uBreeze?.value);

  return {
    gust: Number(uniforms.uGust?.value),
    hard: breeze.length(),
    way: breeze.angle(),
  };
};

/** A wind that has been blowing in one weather all along. */
const windIn = (weather: Weather): Wind => {
  const wind = createWind();
  wind.update(weather, 0, 0, false);

  return wind;
};

describe("the wind", () => {
  it("blows hardest in a breeze and least in the heat", () => {
    expect(STRENGTH.breezy).toBe(1);
    expect(STRENGTH.rain).toBeLessThan(STRENGTH.breezy);
    expect(STRENGTH.clear).toBeLessThan(STRENGTH.rain);
    expect(STRENGTH.hot).toBeLessThan(STRENGTH.clear);
    expect(STRENGTH.hot).toBeGreaterThan(0);
  });

  it("blows as hard as the weather it starts in, from the first", () => {
    const wind = createWind();
    wind.update("rain", 30, 5, false);

    expect(blowing(wind).hard).toBeCloseTo(STRENGTH.rain, 10);
    expect(blowing(windIn("breezy")).hard).toBeCloseTo(STRENGTH.breezy, 10);
    expect(blowing(windIn("clear")).hard).toBeCloseTo(STRENGTH.clear, 10);
    expect(blowing(windIn("hot")).hard).toBeCloseTo(STRENGTH.hot, 10);
  });

  it("blows out of the west, whatever the weather", () => {
    const breezy = blowing(windIn("breezy")).way;

    expect(breezy).toBeGreaterThan(0);
    expect(breezy).toBeLessThan(Math.PI / 4);
    expect(blowing(windIn("hot")).way).toBeCloseTo(breezy, 10);
    expect(blowing(windIn("rain")).way).toBeCloseTo(breezy, 10);
  });

  it("comes round to a change in the weather over some seconds", () => {
    const wind = windIn("hot");
    wind.update("breezy", 1, 1, false);
    const soon = blowing(wind).hard;

    for (let second = 2; second <= 60; second += 1) {
      wind.update("breezy", second, 1, false);
    }

    expect(soon).toBeGreaterThan(STRENGTH.hot + 0.1);
    expect(soon).toBeLessThan(STRENGTH.breezy - 0.3);
    expect(blowing(wind).hard).toBeCloseTo(STRENGTH.breezy, 6);
  });

  it("changes just as quickly whatever the frame rate", () => {
    const slow = windIn("clear");
    const quick = windIn("clear");
    slow.update("breezy", 2, 2, false);

    for (let frame = 1; frame <= 120; frame += 1) {
      quick.update("breezy", frame / 60, 1 / 60, false);
    }

    expect(blowing(quick).hard).toBeCloseTo(blowing(slow).hard, 10);
  });

  it("takes up a change at once when no time has gone by", () => {
    const wind = windIn("hot");
    wind.update("breezy", 0, 0, false);

    expect(blowing(wind).hard).toBeCloseTo(STRENGTH.breezy, 10);
  });

  it("drops when it is held still, whatever the weather", () => {
    const wind = windIn("breezy");
    wind.update("breezy", 1, 1, true);
    const dropping = blowing(wind).hard;

    for (let second = 2; second <= 60; second += 1) {
      wind.update("breezy", second, 1, true);
    }

    const held = createWind();
    held.update("breezy", 0, 0, true);

    expect(dropping).toBeLessThan(STRENGTH.breezy - 0.2);
    expect(dropping).toBeGreaterThan(0.5);
    expect(blowing(wind).hard).toBeCloseTo(0, 6);
    expect(blowing(held).hard).toBe(0);
  });

  it("keeps the time its gusts cross the grass by", () => {
    const wind = windIn("clear");
    const before = blowing(wind).gust;
    wind.update("clear", 12.5, 0.016, false);

    expect(before).toBe(0);
    expect(blowing(wind).gust).toBe(12.5);
  });

  it("begins the time again on a page left open, before the card keeps it coarsely", () => {
    const wind = windIn("clear");
    wind.update("clear", CARD_TIME_SECONDS - 1, 0.016, false);
    const late = blowing(wind).gust;
    wind.update("clear", CARD_TIME_SECONDS * 14 + 2.5, 0.016, false);

    expect(late).toBe(CARD_TIME_SECONDS - 1);
    expect(blowing(wind).gust).toBe(2.5);
  });

  it("drops to nothing when it is held still, and not only towards it", () => {
    const wind = windIn("breezy");

    for (let frame = 1; frame <= 30 * 60; frame += 1) {
      wind.update("breezy", frame / 60, 1 / 60, true);
    }

    expect(blowing(wind).hard).toBe(0);
  });

  it("gets all the way to the weather's own strength", () => {
    const wind = windIn("hot");

    for (let frame = 1; frame <= 30 * 60; frame += 1) {
      wind.update("breezy", frame / 60, 1 / 60, false);
    }

    expect(blowing(wind).hard).toBeCloseTo(STRENGTH.breezy, 12);
  });

  it("leaves cloth hanging in no wind, and stills its wave with the last of one", () => {
    const { vertexShader } = compiled(
      createWind().sway(new MeshLambertMaterial())
    );

    expect(vertexShader).toContain(
      "return reach < 0.0 ? vec3(0.0, -0.55, 0.0) * -reach : vec3(0.0);"
    );
    expect(vertexShader).toContain(
      "float waving = (0.3 + hard * 0.5) * smoothstep(0.0, 0.1, hard);"
    );
  });
});

describe("what sways in the wind", () => {
  it("is the material it was, marked as a kind of its own", () => {
    const wind = createWind();
    const plain = new MeshLambertMaterial();
    const key = plain.customProgramCacheKey();
    const swayed = wind.sway(plain);

    expect(swayed).toBe(plain);
    expect(swayed.customProgramCacheKey()).not.toBe(key);
    expect(swayed.customProgramCacheKey()).toEndWith("|blown");
    expect(wind.sway(grassMaterial()).customProgramCacheKey()).toBe(
      "grass|blown"
    );
  });

  it("is moved by the graphics card, each corner by how far it may sway", () => {
    const wind = createWind();
    const { vertexShader } = compiled(wind.sway(new MeshLambertMaterial()));

    expect(vertexShader).toContain("attribute float sway;");
    expect(vertexShader).toContain("vec3 blown(vec3 at, float reach)");
    expect(vertexShader).toContain("rooted.xyz += blown(rooted.xyz, sway);");
    expect(vertexShader).toContain("#include <common>");
  });

  it("is set down, lit and shadowed where the wind has moved it to", () => {
    const wind = createWind();
    const plain = ShaderLib.lambert.vertexShader;
    const { vertexShader } = compiled(wind.sway(new MeshLambertMaterial()));

    expect(plain).toContain("#include <project_vertex>");
    expect(plain).toContain("#include <worldpos_vertex>");
    expect(vertexShader).not.toContain("#include <project_vertex>");
    expect(vertexShader).not.toContain("#include <worldpos_vertex>");
    expect(vertexShader).toContain("vec4 worldPosition = rooted;");
  });

  it("moves in the one wind with everything else that sways", () => {
    const wind = createWind();
    const grass = compiled(wind.sway(grassMaterial())).uniforms;
    const leaves = compiled(wind.sway(new MeshLambertMaterial())).uniforms;
    wind.update("breezy", 7, 0, false);

    expect(grass.uGust).toBe(leaves.uGust);
    expect(grass.uBreeze).toBe(leaves.uBreeze);
    expect(grass.uGust?.value).toBe(7);
    expect(grass.uBreeze?.value.length()).toBeCloseTo(STRENGTH.breezy, 10);
  });

  it("keeps what the material already did to its own programs", () => {
    const wind = createWind();
    const lit = compiled(grassMaterial()).fragmentShader;

    const { fragmentShader, vertexShader } = compiled(
      wind.sway(grassMaterial())
    );

    expect(lit).not.toBe(ShaderLib.lambert.fragmentShader);
    expect(fragmentShader).toBe(lit);
    expect(vertexShader).toContain("rooted.xyz += blown(rooted.xyz, sway);");
  });
});
