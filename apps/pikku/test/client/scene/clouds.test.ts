import { describe, expect, it } from "bun:test";

import {
  DataTexture,
  Mesh,
  MeshLambertMaterial,
  RepeatWrapping,
  Vector2,
} from "three";
import type { IUniform, WebGLProgramParametersWithUniforms } from "three";

import { createClouds } from "../../../src/client/scene/clouds.ts";
import type { Clouds, View } from "../../../src/client/scene/clouds.ts";
import type { Weather } from "../../../src/world/weather.ts";
import { compiled } from "./compiled.ts";

/** How far across the square of sky the clouds go round is, in metres. */
const FIELD = 1400;

/** A fine day with the sun well up, seen from the ground. */
const NOON: View = {
  cameraHeight: 2,
  day: 1,
  towardsSun: [0.6, 0.8, 0],
  weather: "clear",
};

/** What a matte material's shader has become once the clouds shade it. */
const shadedBy = (clouds: Clouds): WebGLProgramParametersWithUniforms =>
  compiled(clouds.shade(new MeshLambertMaterial()));

const isNumber = (value: unknown): value is number => typeof value === "number";

/** What a shader is told, where that is a number. */
const told = (uniform: IUniform | undefined): number => {
  const value: unknown = uniform?.value;

  return isNumber(value) ? value : Number.NaN;
};

/** What a shader is told, where that is a pair of numbers. */
const toldBoth = (uniform: IUniform | undefined): [number, number] => {
  const value: unknown = uniform?.value;

  return value instanceof Vector2
    ? [value.x, value.y]
    : [Number.NaN, Number.NaN];
};

/** The picture of the clouds' outlines that a shader is given. */
const pictureIn = (shader: WebGLProgramParametersWithUniforms): DataTexture => {
  const value: unknown = shader.uniforms.uClouds?.value;

  return value instanceof DataTexture ? value : new DataTexture();
};

/** The clouds that drift overhead: every one but the far ones, which stay. */
const driftingIn = (clouds: Clouds): Mesh[] =>
  clouds.group.children
    .slice(0, -1)
    .filter((cloud): cloud is Mesh => cloud instanceof Mesh);

/** The one material every cloud is drawn with. */
const materialOf = (clouds: Clouds): MeshLambertMaterial => {
  const [first] = driftingIn(clouds);

  return first?.material instanceof MeshLambertMaterial
    ? first.material
    : new MeshLambertMaterial();
};

/** How far the clouds' shadows have drifted, as a share of their square. */
const driftedIn = (weather: Weather, elapsed: number): number => {
  const clouds = createClouds();
  const shader = shadedBy(clouds);
  clouds.update({ ...NOON, weather }, elapsed);

  return Math.hypot(...toldBoth(shader.uniforms.uCloudDrift));
};

/** How many times its own size the biggest of the clouds overhead is. */
const sizeIn = (weather: Weather): number => {
  const clouds = createClouds();
  clouds.update({ ...NOON, weather }, 0);

  return Math.max(...driftingIn(clouds).map((cloud) => cloud.scale.x));
};

describe("the shadows of the clouds", () => {
  it("are looked up by whatever is lit, in a picture of the clouds from above", () => {
    const shader = shadedBy(createClouds());
    const vertex = shader.vertexShader;
    const fragment = shader.fragmentShader;

    expect(Object.keys(shader.uniforms).toSorted()).toStrictEqual([
      "uCloudDrift",
      "uCloudShade",
      "uCloudSlant",
      "uClouds",
    ]);
    // Where a corner is under the clouds is worked out once it is placed.
    expect(vertex.indexOf("vCloudAt =")).toBeGreaterThan(
      vertex.indexOf("#include <project_vertex>")
    );
    expect(vertex.indexOf("varying vec2 vCloudAt;")).toBeGreaterThan(
      vertex.indexOf("#include <common>")
    );
    // And the sun's own light is dimmed by what the picture says is there.
    expect(fragment.indexOf("texture2D(uClouds, vCloudAt)")).toBeGreaterThan(
      fragment.indexOf("#include <aomap_fragment>")
    );
    expect(fragment.indexOf("uniform sampler2D uClouds;")).toBeGreaterThan(
      fragment.indexOf("#include <common>")
    );
  });

  it("leave in place whatever a material already did to its shader", () => {
    const lit = new MeshLambertMaterial();

    lit.onBeforeCompile = (own) => {
      own.uniforms.uOwn = { value: 7 };
      own.vertexShader = `// Its own.\n${own.vertexShader}`;
    };

    const shader = compiled(createClouds().shade(lit));

    expect(told(shader.uniforms.uOwn)).toBe(7);
    expect(shader.vertexShader.startsWith("// Its own.")).toBeTruthy();
    expect(shader.vertexShader).toContain("vCloudAt =");
  });

  it("have what they fall on compiled apart from what they do not", () => {
    const clouds = createClouds();
    const plain = new MeshLambertMaterial();
    const shaded = clouds.shade(new MeshLambertMaterial());
    const other = clouds.shade(new MeshLambertMaterial());

    expect(shaded.customProgramCacheKey()).not.toBe(
      plain.customProgramCacheKey()
    );
    expect(other.customProgramCacheKey()).toBe(shaded.customProgramCacheKey());
  });

  it("are darkest right under each cloud, with clear sky between", () => {
    const clouds = createClouds();
    const picture = pictureIn(shadedBy(clouds));
    const { data, height, width } = picture.image;
    clouds.update(NOON, 0);

    const under = driftingIn(clouds).map(({ position }) => {
      const column = Math.floor((position.x / FIELD + 0.5) * width);
      const row = Math.floor((position.z / FIELD + 0.5) * height);

      return data?.[row * width + column];
    });

    expect(under).toHaveLength(15);
    expect(new Set(under)).toStrictEqual(new Set([255]));
    expect(Math.min(...(data ?? []))).toBe(0);
    // The square of sky goes round, and so does the picture of it.
    expect([picture.wrapS, picture.wrapT]).toStrictEqual([
      RepeatWrapping,
      RepeatWrapping,
    ]);
  });

  it("fall away from the sun, further the lower it is, and only so far", () => {
    const clouds = createClouds();
    const shader = shadedBy(clouds);

    const slantFor = (towardsSun: View["towardsSun"]): [number, number] => {
      clouds.update({ ...NOON, towardsSun }, 0);

      return toldBoth(shader.uniforms.uCloudSlant);
    };

    const high = slantFor([0.6, 0.8, 0]);
    const low = slantFor([0.6, 0.2, 0.77]);

    expect(high).toStrictEqual([0.6 / 0.8, 0]);
    expect(low[0]).toBeGreaterThan(high[0]);
    expect(low[1]).toBeGreaterThan(low[0]);
    // A sun on the horizon would throw them for ever.
    expect(slantFor([1, 0.01, 0])).toStrictEqual(slantFor([1, 0.1, 0]));
    expect(slantFor([1, 0, 0])[0]).toBeLessThan(6);
  });

  it("are fainter by night, and are not thrown at all in the rain", () => {
    const clouds = createClouds();
    const shader = shadedBy(clouds);

    const shadeFor = (view: Partial<View>): number => {
      clouds.update({ ...NOON, ...view }, 0);

      return told(shader.uniforms.uCloudShade);
    };

    const byDay = shadeFor({ day: 1 });
    const atDusk = shadeFor({ day: 0.5 });
    const byNight = shadeFor({ day: 0 });

    expect(byDay).toBeGreaterThan(0.5);
    expect(byDay).toBeLessThan(1);
    expect(atDusk).toBeLessThan(byDay);
    expect(byNight).toBeLessThan(atDusk);
    expect(shadeFor({ weather: "rain" })).toBe(0);
  });

  it("drift along under their clouds", () => {
    const clouds = createClouds();
    const shader = shadedBy(clouds);
    clouds.update(NOON, 0);
    const [cloud] = driftingIn(clouds);
    const from = cloud?.position.clone();
    clouds.update(NOON, 20);
    const [east, south] = toldBoth(shader.uniforms.uCloudDrift);

    expect(east).toBeGreaterThan(0);
    expect(south).toBeGreaterThan(0);
    expect(((cloud?.position.x ?? 0) - (from?.x ?? 0)) / FIELD).toBeCloseTo(
      east
    );
    expect(((cloud?.position.z ?? 0) - (from?.z ?? 0)) / FIELD).toBeCloseTo(
      south
    );
  });
});

describe("the clouds in each weather", () => {
  it("drift faster the more wind there is, and stay put when no time passes", () => {
    expect(driftedIn("breezy", 10)).toBeGreaterThan(driftedIn("rain", 10));
    expect(driftedIn("rain", 10)).toBeGreaterThan(driftedIn("clear", 10));
    expect(driftedIn("clear", 10)).toBeGreaterThan(driftedIn("hot", 10));
    expect(driftedIn("breezy", 0)).toBe(0);
    expect(driftedIn("breezy", -10)).toBe(0);
  });

  it("gather into one grey lid for the rain, a little at a time", () => {
    const clouds = createClouds();
    const rain: View = { ...NOON, weather: "rain" };
    clouds.update(NOON, 0);
    const fair = materialOf(clouds).color.r;
    clouds.update(rain, 1);
    const gathering = materialOf(clouds).color.r;

    for (let second = 0; second < 120; second += 1) {
      clouds.update(rain, 1);
    }

    const lid = materialOf(clouds).color.r;

    expect(fair).toBe(1);
    expect(gathering).toBeLessThan(fair);
    expect(gathering).toBeGreaterThan(0.8);
    expect(lid).toBeLessThan(0.6);
    expect(lid).toBeGreaterThan(0.4);
  });

  it("are biggest in the rain and smallest in the heat", () => {
    expect(sizeIn("rain")).toBeGreaterThan(sizeIn("breezy"));
    expect(sizeIn("breezy")).toBeGreaterThan(sizeIn("clear"));
    expect(sizeIn("clear")).toBeGreaterThan(sizeIn("hot"));
    expect(sizeIn("hot")).toBeGreaterThan(0.5);
  });

  it("thin to nothing at the edge of their square of sky, and go round it unseen", () => {
    const clouds = createClouds();
    const breezy: View = { ...NOON, weather: "breezy" };
    clouds.update(breezy, 0);
    const [cloud] = driftingIn(clouds);
    const sizes: number[] = [];
    const goingRound: number[] = [];
    let east = cloud?.position.x ?? 0;

    // Long enough on the wind for it to have gone right across the square.
    for (let step = 0; step < 150; step += 1) {
      clouds.update(breezy, 2);
      const size = cloud?.scale.x ?? 0;
      sizes.push(size);

      if ((cloud?.position.x ?? 0) < east) {
        goingRound.push(size);
      }

      east = cloud?.position.x ?? 0;
    }

    expect(goingRound.length).toBeGreaterThan(0);
    expect(Math.max(...goingRound)).toBeLessThan(0.05);
    expect(Math.max(...sizes)).toBeCloseTo(1, 3);
  });
});

describe("the clouds when they are done with", () => {
  it("let go of their picture and of what they are drawn with", () => {
    const clouds = createClouds();
    const gone: string[] = [];

    pictureIn(shadedBy(clouds)).addEventListener("dispose", () => {
      gone.push("picture");
    });
    materialOf(clouds).addEventListener("dispose", () => {
      gone.push("material");
    });
    clouds.dispose();

    expect(gone).toStrictEqual(["picture", "material"]);
  });
});
