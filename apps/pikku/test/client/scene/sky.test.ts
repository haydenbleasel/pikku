import { describe, expect, it } from "bun:test";

import {
  BackSide,
  Color,
  Group,
  Mesh,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import type { BufferGeometry, IUniform, WebGLRenderer } from "three";

import { MOON_SEEN, lightAt } from "../../../src/client/scene/light.ts";
import type { Light, MoonFace } from "../../../src/client/scene/light.ts";
import { CARD_TIME_SECONDS } from "../../../src/client/scene/maths.ts";
import { STAR_RIVER } from "../../../src/client/scene/palette.ts";
import { createSky } from "../../../src/client/scene/sky.ts";
import type { Sky } from "../../../src/client/scene/sky.ts";
import {
  COMES_OUT_OVER,
  FAINTEST_AFTER,
  POINTED_FROM,
  RIVER_POLE,
  makeStars,
} from "../../../src/client/scene/stars.ts";
import type { Weather } from "../../../src/world/weather.ts";

/** How far off the dome is, and the stars inside it, in metres. */
const DOME = 3000;
const STARS = 2700;

const FULL: MoonFace = { lit: 1, waxing: true };
const HALF: MoonFace = { lit: 0.5, waxing: true };
const NEW: MoonFace = { lit: 0, waxing: true };
const WANING: MoonFace = { lit: 0.5, waxing: false };

/** What the sky is drawn as: the dome, and the stars inside it. */
interface Drawn {
  dome: Mesh<SphereGeometry, ShaderMaterial>;
  stars: Points<BufferGeometry, ShaderMaterial>;
}

const drawnOf = ({ group }: Sky): Drawn => {
  const [dome, stars] = group.children;

  if (!(
    dome instanceof Mesh &&
    dome.geometry instanceof SphereGeometry &&
    dome.material instanceof ShaderMaterial &&
    stars instanceof Points &&
    stars.material instanceof ShaderMaterial
  )) {
    throw new TypeError("The sky is not a dome and then the stars.");
  }

  return { dome, stars };
};

/** The sky as it is drawn in a light. */
const skyIn = (light: Light): Drawn => {
  const sky = createSky();
  sky.update(light, 0);

  return drawnOf(sky);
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

/** What a form keeps under a name, a row to each star. */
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

/** What a form keeps under a name, each star's row as the card keeps it. */
const keptOf = (geometry: BufferGeometry, name: string): string[] =>
  rowsOf(geometry, name).map((row) => kept(row));

/** How much of the moon shows at an hour, in a weather. */
const moonShownAt = (hour: number, weather: Weather): number =>
  told(skyIn(lightAt(hour, weather, HALF)).dome.material.uniforms.uMoonShown);

/** Where the edge of the light lies on a moon: 1 with none of it lit, -1 with all. */
const turnOf = (moon: MoonFace): number =>
  told(skyIn(lightAt(0, "clear", moon)).dome.material.uniforms.uMoonTurn);

/** Which side of a moon is the lit one: 1 is the right, and -1 the left. */
const litSideOf = (moon: MoonFace): number =>
  told(skyIn(lightAt(0, "clear", moon)).dome.material.uniforms.uMoonSide);

/** Has the stars drawn into a picture with this many pixels to one of the page's. */
const drawnAt = (stars: Drawn["stars"], pixelRatio: number): void => {
  // SAFETY: the stars ask what draws them how many pixels it has to each
  // of the page's, and nothing else of it.
  const renderer = { getPixelRatio: () => pixelRatio } as WebGLRenderer;

  stars.onBeforeRender(
    renderer,
    new Scene(),
    new PerspectiveCamera(),
    stars.geometry,
    stars.material,
    new Group()
  );
};

describe("the sky", () => {
  const { dome, stars } = drawnOf(createSky());
  const made = makeStars();

  it("is a dome seen from the inside, with the stars hung a little nearer", () => {
    const far = rowsOf(stars.geometry, "position").map((spot) =>
      Math.hypot(...spot)
    );

    expect(dome.geometry.parameters.radius).toBe(DOME);
    expect(dome.material.side).toBe(BackSide);
    expect(Math.min(...far)).toBeCloseTo(STARS, 2);
    expect(Math.max(...far)).toBeCloseTo(STARS, 2);
  });

  it("is drawn before everything else, the dome and then the stars", () => {
    expect([dome.renderOrder, stars.renderOrder]).toStrictEqual([-2, -1]);
    // The stars are laid over the dome, which shows between them.
    expect(stars.material.transparent).toBeTruthy();
    expect(dome.material.transparent).toBeFalsy();
  });

  it("hides nothing that is nearer, and is not greyed by the haze", () => {
    expect(dome.material.depthWrite).toBeFalsy();
    expect(stars.material.depthWrite).toBeFalsy();
    expect(dome.material.fog).toBeFalsy();
    expect(stars.material.fog).toBeFalsy();
  });

  it("has every star there is, each the way it lies from the island", () => {
    const spots = keptOf(stars.geometry, "position");

    expect(spots).toHaveLength(made.length);
    expect(spots).toStrictEqual(
      made.map((star) => kept(star.towards.map((part) => part * STARS)))
    );
  });

  it("gives each star its own brightness, size, colour and twinkle", () => {
    expect(keptOf(stars.geometry, "aBright")).toStrictEqual(
      made.map((star) => kept([star.bright]))
    );
    expect(keptOf(stars.geometry, "aSize")).toStrictEqual(
      made.map((star) => kept([star.size]))
    );
    expect(keptOf(stars.geometry, "aColour")).toStrictEqual(
      made.map((star) => kept(star.colour))
    );
    expect(keptOf(stars.geometry, "aTwinkle")).toStrictEqual(
      made.map((star) => kept([star.phase, star.rate]))
    );
  });

  it("has the graphics card bring the bright stars out first, as the stars' own sum does", () => {
    const { vertexShader } = stars.material;

    expect(vertexShader).toContain(
      `float after = (1.0 - aBright) * ${FAINTEST_AFTER.toFixed(3)};`
    );
    expect(vertexShader).toContain(
      `smoothstep(after, after + ${COMES_OUT_OVER.toFixed(3)}, uShown)`
    );
  });

  it("cuts four points into the stars that are big enough to show them", () => {
    const from = (POINTED_FROM - 0.5).toFixed(3);
    const full = (POINTED_FROM + 0.5).toFixed(3);

    expect(stars.material.vertexShader).toContain(
      `vPointed = smoothstep(${from}, ${full}, aSize);`
    );
    expect(stars.material.fragmentShader).toContain(
      "mix(dotted, pointed, vPointed) * vLight"
    );
  });

  it("glows faintly behind the river of stars, where the river lies", () => {
    const { uniforms } = dome.material;

    expect(toldThree(uniforms.uRiver)).toStrictEqual([...RIVER_POLE]);
    expect(toldThree(uniforms.uRiverColour)).toStrictEqual([...STAR_RIVER]);
    expect(dome.material.fragmentShader).toContain("dot(way, uRiver)");
  });
});

describe("the sky through the day and the weather", () => {
  it("is the colour of the light there is, overhead and down at the horizon", () => {
    const sky = createSky();
    const { uniforms } = drawnOf(sky).dome.material;
    const fine = lightAt(12, "clear");
    const wet = lightAt(12, "rain");
    sky.update(fine, 0);
    const fair = [toldThree(uniforms.uZenith), toldThree(uniforms.uHorizon)];
    sky.update(wet, 0);

    expect(fair).toStrictEqual([[...fine.zenith], [...fine.horizon]]);
    expect(toldThree(uniforms.uZenith)).toStrictEqual([...wet.zenith]);
    expect(toldThree(uniforms.uHorizon)).toStrictEqual([...wet.horizon]);
    expect(toldThree(uniforms.uZenith)).not.toStrictEqual(fair[0]);
  });

  it("has the sun in it by day, where the light comes from and of its colour", () => {
    const morning = lightAt(9, "hot");
    const { uniforms } = skyIn(morning).dome.material;

    expect(told(uniforms.uDay)).toBe(1);
    expect(toldThree(uniforms.uSun)).toStrictEqual([...morning.towardsSun]);
    expect(toldThree(uniforms.uSunColour)).toStrictEqual([...morning.sun]);
  });

  it("has the moon in it after dark, low in the sky where it is seen", () => {
    const { uniforms } = skyIn(lightAt(0, "clear", HALF)).dome.material;

    expect(told(uniforms.uDay)).toBe(0);
    expect(told(uniforms.uMoonShown)).toBe(1);
    expect(toldThree(uniforms.uMoon)).toStrictEqual([...MOON_SEEN]);
  });

  it("brings the moon up as the night comes on, and never by day or through rain", () => {
    expect(moonShownAt(13, "clear")).toBe(0);
    expect(moonShownAt(20.8, "clear")).toBeGreaterThan(0);
    expect(moonShownAt(20.8, "clear")).toBeLessThan(1);
    expect(moonShownAt(23, "breezy")).toBe(1);
    expect(moonShownAt(23, "rain")).toBe(0);
  });

  it("lights as much of the moon's face as is lit tonight", () => {
    expect(turnOf(NEW)).toBe(1);
    expect(turnOf(HALF)).toBe(0);
    expect(turnOf(FULL)).toBe(-1);
    expect(turnOf({ lit: 0.25, waxing: true })).toBe(0.5);
  });

  it("lights the moon on the right while it grows, and on the left after", () => {
    expect(litSideOf(HALF)).toBe(1);
    expect(litSideOf(WANING)).toBe(-1);
    expect(turnOf(WANING)).toBe(turnOf(HALF));
  });

  it("brings the stars out after dark, with less of their light the brighter the moon", () => {
    const dark = skyIn(lightAt(23, "clear", NEW));
    const moonlit = skyIn(lightAt(23, "clear", FULL));
    const shown = told(moonlit.stars.material.uniforms.uShown);

    expect(dark.stars.visible).toBeTruthy();
    expect(told(dark.stars.material.uniforms.uShown)).toBe(1);
    expect(moonlit.stars.visible).toBeTruthy();
    expect(shown).toBeCloseTo(0.6, 10);
    // The glow behind the river goes by the same light as the stars in it.
    expect(told(moonlit.dome.material.uniforms.uStars)).toBe(shown);
  });

  it("puts the stars away by day and in the rain", () => {
    const noon = skyIn(lightAt(12, "clear", NEW));
    const wet = skyIn(lightAt(23, "rain", NEW));

    expect(noon.stars.visible).toBeFalsy();
    expect(told(noon.stars.material.uniforms.uShown)).toBe(0);
    expect(wet.stars.visible).toBeFalsy();
    expect(told(wet.stars.material.uniforms.uShown)).toBe(0);
    expect(told(wet.dome.material.uniforms.uStars)).toBe(0);
  });

  it("stops drawing the stars for the last trace of their light before sunrise", () => {
    const sky = createSky();
    const { stars } = drawnOf(sky);
    const fading = lightAt(5.3, "clear", NEW);
    const last = lightAt(5.55, "clear", NEW);
    sky.update(fading, 0);
    const stillOut = stars.visible;
    sky.update(last, 0);

    expect(fading.stars).toBeGreaterThan(last.stars);
    expect(stillOut).toBeTruthy();
    expect(last.stars).toBeGreaterThan(0);
    expect(stars.visible).toBeFalsy();
  });

  it("twinkles the stars by the scene's clock, and holds them still when it stops", () => {
    const sky = createSky();
    const { stars } = drawnOf(sky);
    const night = lightAt(23, "clear");
    sky.update(night, 12.5);
    const twinkling = told(stars.material.uniforms.uSeconds);
    sky.update(night, 0);

    expect(twinkling).toBe(12.5);
    expect(told(stars.material.uniforms.uSeconds)).toBe(0);

    // On a page left open the time begins again, and is never kept coarsely.
    sky.update(night, CARD_TIME_SECONDS * 5 + 3);

    expect(told(stars.material.uniforms.uSeconds)).toBe(3);
    expect(stars.material.vertexShader).toContain(
      "sin(uSeconds * aTwinkle.y + aTwinkle.x)"
    );
  });

  it("draws a star as many pixels of the page across whatever the picture is drawn at", () => {
    const { stars } = drawnOf(createSky());
    const before = told(stars.material.uniforms.uPixels);
    drawnAt(stars, 2);
    const sharp = told(stars.material.uniforms.uPixels);
    drawnAt(stars, 0.75);

    expect(before).toBe(1);
    expect(sharp).toBe(2);
    expect(told(stars.material.uniforms.uPixels)).toBe(0.75);
    expect(stars.material.vertexShader).toContain(
      "gl_PointSize = aSize * uPixels;"
    );
  });
});
