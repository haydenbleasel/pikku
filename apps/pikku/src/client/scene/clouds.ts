import {
  DataTexture,
  Group,
  LinearFilter,
  Mesh,
  MeshLambertMaterial,
  RedFormat,
  RepeatWrapping,
  Vector2,
} from "three";
import type { Material } from "three";

import { createRandom, hashUnit } from "../../world/random.ts";
import type { Weather } from "../../world/weather.ts";
import { blob, createForm, toGeometry } from "./kit.ts";
import type { Form } from "./kit.ts";
import { TAU, approach, clamp, smoothstep } from "./maths.ts";
import { CLOUD, CLOUD_UNDER, blend } from "./palette.ts";

/**
 * The clouds. A handful drift over the island on the wind, going round and
 * round a square of sky, and each throws its shadow on whatever is under
 * it. The shadows are not worked out from the clouds as other shadows are:
 * the clouds are too far up. Their outlines are kept in a small picture,
 * and everything that is lit looks itself up in it along the way to the sun.
 */

/** How far across the square of sky is, in metres, and how many clouds. */
const FIELD = 1400;
const COUNT = 15;

/** How high the clouds are, lowest and highest, and for their shadows. */
const LOWEST = 80;
const HIGHEST = 150;
const SHADOW_HEIGHT = 110;

/** How many points across the picture of their outlines is. */
const MAP = 160;

/** How near the edge of the square a cloud starts to thin away. */
const THINS = 160;
const SEED = 2024;

interface Cloud {
  /** Where it is in the square, each way, from 0 to 1. */
  u: number;
  v: number;
  /** Half its length, in metres, and the way it lies. */
  size: number;
  turn: number;
  height: number;
  seed: number;
}

const drifting = (): Cloud[] => {
  const random = createRandom(SEED);

  return Array.from({ length: COUNT }, (_, index) => ({
    height: LOWEST + random() * (HIGHEST - LOWEST),
    seed: index * 37 + 5,
    size: 38 + random() * 44,
    turn: (random() - 0.5) * 0.9,
    u: (index + random() * 0.8) / COUNT,
    v: random(),
  }));
};

/** How much narrower a cloud is than it is long. */
const NARROW = 0.56;

/** A cloud, built about its own middle: a row of lumps with a flat base. */
const cloudForm = ({ size, seed }: Cloud): Form => {
  const form = createForm();
  const lumps = 4 + Math.floor(hashUnit(seed, 1) * 3);

  for (let lump = 0; lump < lumps; lump += 1) {
    const along = lumps === 1 ? 0 : (lump / (lumps - 1)) * 2 - 1;

    // The lumps in the middle of a cloud are the biggest.
    const big =
      size *
      (0.5 - Math.abs(along) * 0.2) *
      (0.8 + hashUnit(seed, 10 + lump) * 0.4);

    blob(
      form,
      [
        along * size * 0.72,
        big * 0.2,
        (hashUnit(seed, 20 + lump) - 0.5) * size * NARROW * 0.7,
      ],
      {
        colour: (chance) => blend(CLOUD_UNDER, CLOUD, 0.5 + chance * 0.5),
        detail: 1,
        radius: [big, big * 0.62, big * 0.9],
        roughness: 0.16,
        seed: seed + lump,
      }
    );
  }

  // A cloud is flat underneath.
  for (let index = 1; index < form.positions.length; index += 3) {
    form.positions[index] = Math.max(form.positions[index] ?? 0, 0);
  }

  return form;
};

/** The far clouds, which stand along the horizon and stay where they are. */
const FAR_COUNT = 20;

const farForm = (): Form => {
  const form = createForm();
  const random = createRandom(SEED + 1);

  for (let index = 0; index < FAR_COUNT; index += 1) {
    const round = ((index + random() * 0.7) / FAR_COUNT) * TAU;
    const out = 520 + random() * 760;

    const cloud = cloudForm({
      height: 0,
      seed: index * 53 + 900,
      size: 60 + random() * 80,
      turn: 0,
      u: 0,
      v: 0,
    });

    // They stand a few degrees over the horizon, where the camera looks.
    const high = out * Math.tan(0.035 + random() * 0.11);
    const cos = Math.cos(round + Math.PI / 2);
    const sin = Math.sin(round + Math.PI / 2);

    for (let corner = 0; corner < cloud.positions.length; corner += 3) {
      const x = cloud.positions[corner] ?? 0;
      const z = cloud.positions[corner + 2] ?? 0;
      form.positions.push(
        Math.cos(round) * out + x * cos - z * sin,
        high + (cloud.positions[corner + 1] ?? 0),
        Math.sin(round) * out + x * sin + z * cos
      );
    }

    form.colours.push(...cloud.colours);
  }

  return form;
};

/** The picture of the clouds' outlines, as seen from straight above. */
const outlines = (clouds: readonly Cloud[]): DataTexture => {
  const data = new Uint8Array(MAP * MAP);

  for (let row = 0; row < MAP; row += 1) {
    for (let column = 0; column < MAP; column += 1) {
      let shade = 0;

      for (const cloud of clouds) {
        // The square goes round, so the nearest copy of a cloud is used.
        let across = ((column + 0.5) / MAP - cloud.u) * FIELD;
        let down = ((row + 0.5) / MAP - cloud.v) * FIELD;
        across -= Math.round(across / FIELD) * FIELD;
        down -= Math.round(down / FIELD) * FIELD;

        const along =
          across * Math.cos(cloud.turn) + down * Math.sin(cloud.turn);

        const aside =
          -across * Math.sin(cloud.turn) + down * Math.cos(cloud.turn);

        const reach = Math.hypot(
          along / cloud.size,
          aside / (cloud.size * NARROW)
        );

        shade = Math.max(shade, 1 - smoothstep((reach - 0.5) / 0.65));
      }

      data[row * MAP + column] = Math.round(shade * 255);
    }
  }

  const texture = new DataTexture(data, MAP, MAP, RedFormat);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;

  return texture;
};

/** How fast the clouds drift in each weather, in metres a second. */
const DRIFT: Readonly<Record<Weather, number>> = {
  breezy: 6.5,
  clear: 3,
  hot: 1.4,
  rain: 5,
};

/** The way they drift, as an angle on the map: with the wind. */
const DRIFTS = 0.32;

/** How big the clouds are in each weather, and how grey. */
const COVER: Readonly<Record<Weather, number>> = {
  breezy: 1,
  clear: 0.9,
  hot: 0.6,
  rain: 1.9,
};

const RAIN_GREY = 0.52;

/** How much of the sun a cloud keeps off what is under it, by day. */
const SHADE = 0.62;

/** How high the camera is as the clouds thin away, and where they are gone. */
const THIN_FROM = 34;
const THIN_GONE = 62;

const SPOT = `
  uniform vec2 uCloudSlant;
  uniform vec2 uCloudDrift;
  varying vec2 vCloudAt;
`;

const SPOTTED = `
  vec4 underCloud = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    underCloud = instanceMatrix * underCloud;
  #endif
  underCloud = modelMatrix * underCloud;
  vCloudAt =
    (underCloud.xz + uCloudSlant * (${SHADOW_HEIGHT.toFixed(1)} - underCloud.y)) /
      ${FIELD.toFixed(1)} + 0.5 - uCloudDrift;
`;

const SHADED = `
  uniform sampler2D uClouds;
  uniform float uCloudShade;
  varying vec2 vCloudAt;
`;

const SHADING = `
  reflectedLight.directDiffuse *=
    1.0 - uCloudShade * texture2D(uClouds, vCloudAt).r;
`;

export interface View {
  weather: Weather;
  /** The way to the sun, and how much of a day it is: 0 at night, 1 by day. */
  towardsSun: readonly [number, number, number];
  day: number;
  /** How high the camera is, in metres. */
  cameraHeight: number;
}

export interface Clouds {
  group: Group;
  /** Has a material darken wherever a cloud's shadow falls. */
  shade: <Kind extends Material>(material: Kind) => Kind;
  /** Moves the clouds on. `elapsed` is how long since the last frame. */
  update: (view: View, elapsed: number) => void;
  dispose: () => void;
}

export const createClouds = (): Clouds => {
  const clouds = drifting();
  const texture = outlines(clouds);
  const slant = { value: new Vector2() };
  const drift = { value: new Vector2() };
  const shade = { value: 0 };
  const map = { value: texture };

  const material = new MeshLambertMaterial({
    transparent: true,
    vertexColors: true,
  });

  const group = new Group();

  const near = clouds.map((cloud) => {
    const mesh = new Mesh(toGeometry(cloudForm(cloud)), material);
    mesh.rotation.y = -cloud.turn;
    group.add(mesh);

    return mesh;
  });

  const far = new Mesh(toGeometry(farForm()), material);
  group.add(far);

  let cover: number | null = null;
  let grey: number | null = null;

  return {
    dispose: () => {
      texture.dispose();
      material.dispose();
    },
    group,
    shade: (lit) => {
      const before = lit.onBeforeCompile;
      lit.onBeforeCompile = (shader, renderer) => {
        before.call(lit, shader, renderer);
        shader.uniforms.uClouds = map;
        shader.uniforms.uCloudShade = shade;
        shader.uniforms.uCloudSlant = slant;
        shader.uniforms.uCloudDrift = drift;
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", `#include <common>\n${SPOT}`)
          .replace(
            "#include <project_vertex>",
            `#include <project_vertex>\n${SPOTTED}`
          );
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>\n${SHADED}`)
          .replace(
            "#include <aomap_fragment>",
            `#include <aomap_fragment>\n${SHADING}`
          );
      };

      const key = lit.customProgramCacheKey();
      lit.customProgramCacheKey = () => `${key}|clouded`;

      return lit;
    },
    update: ({ weather, towardsSun, day, cameraHeight }, elapsed) => {
      const ease = elapsed > 0 ? approach(0.25, elapsed) : 1;
      cover =
        cover === null
          ? COVER[weather]
          : cover + (COVER[weather] - cover) * ease;
      const wanted = weather === "rain" ? RAIN_GREY : 1;
      grey = grey === null ? wanted : grey + (wanted - grey) * ease;

      const moved = (DRIFT[weather] * Math.max(elapsed, 0)) / FIELD;
      drift.value.set(
        (drift.value.x + Math.cos(DRIFTS) * moved) % 1,
        (drift.value.y + Math.sin(DRIFTS) * moved) % 1
      );
      const [x, y, z] = towardsSun;
      const steep = Math.max(y, 0.18);
      slant.value.set(x / steep, z / steep);
      // Rain clouds are one grey lid, which throws no shadows of its own.
      shade.value =
        SHADE * clamp(0.3 + day * 0.7, 0, 1) * (weather === "rain" ? 0 : 1);

      material.color.setScalar(grey);
      material.opacity =
        1 - smoothstep((cameraHeight - THIN_FROM) / (THIN_GONE - THIN_FROM));
      group.visible = material.opacity > 0.01;

      for (const [index, cloud] of clouds.entries()) {
        const mesh = near[index];

        if (mesh) {
          const u = (((cloud.u + drift.value.x) % 1) + 1) % 1;
          const v = (((cloud.v + drift.value.y) % 1) + 1) % 1;
          const edge = Math.min(u, 1 - u, v, 1 - v) * FIELD;
          mesh.position.set((u - 0.5) * FIELD, cloud.height, (v - 0.5) * FIELD);
          mesh.scale.setScalar(cover * smoothstep(edge / THINS) + 0.0001);
        }
      }

      far.scale.set(1, 0.7 + cover * 0.3, 1);
    },
  };
};
