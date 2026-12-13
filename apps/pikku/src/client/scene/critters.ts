import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  Points,
  ShaderMaterial,
} from "three";

import { createRandom } from "../../world/random.ts";
import type { Weather } from "../../world/weather.ts";
import type { Bees } from "../../world/year.ts";
import { tuftsOn } from "./grass.ts";
import type { Ground } from "./ground.ts";
import { toGround } from "./island.ts";
import { TAU, cardTime } from "./maths.ts";
import type { Rgb } from "./palette.ts";
import { BEE, BROOM, DAISY, LAVENDER, POPPY, hex } from "./palette.ts";
import { HIVES } from "./things.ts";

/**
 * The small things that fly: butterflies over the flowers by day, bees
 * about the hives while the year has them out, gulls wheeling over the
 * island, and fireflies after dark where it is damp.
 * None of them is anything but a few triangles or a dot of light, moved
 * about on the graphics card along a path each keeps to.
 */

const SEED = 606;

/** Everything about a flier that is its own. */
export interface Flier {
  /** The middle of where it flies, in metres. */
  home: readonly [number, number, number];
  /** How wide its round is, how fast it goes, how it strays and bobs. */
  round: readonly [number, number, number, number];
  /** How long a wing is, how fast it beats and how far. */
  wing: readonly [number, number, number];
  tint: Rgb;
}

const WINGS: readonly Rgb[] = [DAISY, BROOM, LAVENDER, POPPY, hex("#F6B26B")];
const GULL: Rgb = hex("#F4F6F8");

/** How many butterflies and gulls there are. */
const BUTTERFLIES = 44;
const GULLS = 7;

/** How many bees are about each hive, at each time of the year. */
export const BEES_A_HIVE: Readonly<Record<Bees, number>> = {
  busy: 6,
  few: 1,
  quiet: 0,
};

/** How high above the grass the bees keep, about the hives' doors. */
const BEES_FLY_AT = 0.5;

/** The bees: small, quick, and never far from the hive they belong to. */
export const beesAbout = (ground: Ground, out: Bees): Flier[] => {
  const random = createRandom(SEED + 2);
  const found: Flier[] = [];

  for (const hive of HIVES) {
    const spot = toGround(hive);
    const foot = ground.heightAt(spot.x, spot.z);

    for (let bee = 0; bee < BEES_A_HIVE[out]; bee += 1) {
      found.push({
        home: [
          spot.x + (random() - 0.5) * 0.4,
          foot + BEES_FLY_AT + random() * 0.5,
          spot.z + (random() - 0.5) * 0.4,
        ],
        // Wide enough a round to come out from behind the hive.
        round: [0.45 + random() * 0.4, 1.8 + random() * 1.6, 0.5, 0.16],
        tint: BEE,
        wing: [0.05 + random() * 0.015, 46 + random() * 14, 0.9],
      });
    }
  }

  return found;
};

const fliers = (ground: Ground, bees: Bees): Flier[] => {
  const random = createRandom(SEED);
  const meadow = tuftsOn().filter((tuft) => tuft.lush > 0.5);
  const found: Flier[] = [];

  for (let index = 0; index < BUTTERFLIES && meadow.length > 0; index += 1) {
    const tuft = meadow[Math.floor(random() * meadow.length)];

    if (tuft) {
      const spot = toGround(tuft);
      found.push({
        home: [spot.x, ground.heightAt(spot.x, spot.z) + 0.5, spot.z],
        round: [0.9 + random() * 1.6, 0.5 + random() * 0.5, 0.5, 0.22],
        tint: WINGS[Math.floor(random() * WINGS.length)] ?? DAISY,
        wing: [0.07 + random() * 0.04, 15 + random() * 8, 1.1],
      });
    }
  }

  for (let index = 0; index < GULLS; index += 1) {
    const about = random() * TAU;
    const out = 20 + random() * 60;
    found.push({
      home: [
        20 + Math.cos(about) * out,
        20 + random() * 26,
        -10 + Math.sin(about) * out,
      ],
      round: [18 + random() * 30, 0.16 + random() * 0.1, 0.12, 1.4],
      tint: GULL,
      wing: [0.62 + random() * 0.2, 2.6 + random() * 1.2, 0.5],
    });
  }

  found.push(...beesAbout(ground, bees));

  return found;
};

/** A pair of wings, each a triangle, hinged along the body. */
const wings = (): number[] => [
  0, 0, -0.3, 0, 0, 0.42, 1, 0, 0.1, 0, 0, -0.3, -1, 0, 0.1, 0, 0, 0.42,
];

const FLYING = `
  attribute vec3 home;
  attribute float phase;
  attribute vec4 round;
  attribute vec3 wing;
  attribute vec3 tint;
  uniform float uTime;
  uniform float uOut;
  varying vec3 vTint;
  varying float vUnder;

  vec3 along(float turn) {
    return home + vec3(
      cos(turn) * round.x + sin(turn * 2.7 + phase) * round.x * round.z,
      sin(turn * 3.1 + phase) * round.w,
      sin(turn) * round.x + cos(turn * 2.3 + phase * 2.0) * round.x * round.z
    );
  }

  void main() {
    float turn = uTime * round.y + phase;
    vec3 at = along(turn);
    vec3 ahead = along(turn + 0.05) - at;
    vec2 way = normalize(ahead.xz + vec2(0.0001, 0.0));
    // The wings beat about the body, which lies the way it is going.
    float beat = sin(uTime * wing.y + phase * 7.0) * wing.z + 0.15;
    float span = position.x;
    vec3 flapped = vec3(span * cos(beat), abs(span) * sin(beat), position.z);
    flapped *= wing.x * uOut;
    vec3 turned = vec3(
      flapped.x * way.y + flapped.z * way.x,
      flapped.y,
      -flapped.x * way.x + flapped.z * way.y
    );
    vTint = tint;
    vUnder = position.x * beat;
    gl_Position = projectionMatrix * viewMatrix * vec4(at + turned, 1.0);
  }
`;

const FLOWN = `
  uniform vec3 uLight;
  varying vec3 vTint;
  varying float vUnder;
  void main() {
    gl_FragColor = vec4(vTint * uLight * (gl_FrontFacing ? 1.0 : 0.82), 1.0);
    #include <colorspace_fragment>
  }
`;

/** How many fireflies there are, and how big each one's glow is, in metres. */
const FIREFLIES = 110;
const GLOW_SIZE = 0.12;

const GLOWING = `
  attribute float phase;
  uniform float uTime;
  uniform float uScale;
  uniform float uLit;
  varying float vLit;
  void main() {
    vec3 at = position + vec3(
      sin(uTime * 0.31 + phase * 5.0) * 0.7 + sin(uTime * 0.83 + phase) * 0.25,
      sin(uTime * 0.47 + phase * 3.0) * 0.3,
      cos(uTime * 0.27 + phase * 4.0) * 0.7 + cos(uTime * 0.71 + phase) * 0.25
    );
    // Each one flashes in its own time, and is dark in between.
    float flash = sin(uTime * (0.9 + fract(phase * 0.37) * 0.8) + phase * 9.0);
    vLit = uLit * smoothstep(0.1, 0.8, flash);
    vec4 seen = viewMatrix * vec4(at, 1.0);
    gl_PointSize = ${GLOW_SIZE.toFixed(3)} * uScale / max(-seen.z, 0.1);
    gl_Position = projectionMatrix * seen;
  }
`;

const GLOWN = `
  varying float vLit;
  void main() {
    float reach = length(gl_PointCoord - 0.5) * 2.0;
    float glow =
      (1.0 - smoothstep(0.0, 1.0, reach)) * 0.35 +
      (1.0 - smoothstep(0.0, 0.3, reach));
    gl_FragColor = vec4(vec3(0.82, 1.0, 0.36) * glow * vLit * 2.6, 1.0);
    #include <colorspace_fragment>
  }
`;

export interface Flight {
  /** Drives every wing. It only ever needs to keep going up. */
  seconds: number;
  weather: Weather;
  /** How much of a day it is, and how dark, each from 0 to 1. */
  day: number;
  dark: number;
  /** How bright the day is, for colouring what is not lit as the rest is. */
  light: Rgb;
  /** How many pixels a metre covers, one metre from the camera. */
  scale: number;
}

export interface Critters {
  group: Group;
  update: (flight: Flight) => void;
  dispose: () => void;
}

export const createCritters = (ground: Ground, bees: Bees): Critters => {
  const flying = fliers(ground, bees);
  const pair = new InstancedBufferGeometry();
  pair.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(wings()), 3)
  );
  pair.instanceCount = flying.length;

  const each = (size: number, pick: (flier: Flier) => readonly number[]) =>
    new InstancedBufferAttribute(
      new Float32Array(flying.flatMap((flier) => [...pick(flier)])),
      size
    );

  const random = createRandom(SEED + 1);
  pair.setAttribute(
    "home",
    each(3, (flier) => flier.home)
  );
  pair.setAttribute(
    "round",
    each(4, (flier) => flier.round)
  );
  pair.setAttribute(
    "wing",
    each(3, (flier) => flier.wing)
  );
  pair.setAttribute(
    "tint",
    each(3, (flier) => flier.tint)
  );
  pair.setAttribute(
    "phase",
    new InstancedBufferAttribute(
      new Float32Array(flying.map(() => random() * TAU)),
      1
    )
  );

  const flown = {
    uLight: { value: new Color(1, 1, 1) },
    uOut: { value: 1 },
    uTime: { value: 0 },
  };

  const wingsMesh = new Mesh(
    pair,
    new ShaderMaterial({
      fragmentShader: FLOWN,
      side: DoubleSide,
      uniforms: flown,
      vertexShader: FLYING,
    })
  );

  wingsMesh.frustumCulled = false;

  // Fireflies keep to where it is damp: the Hollow, the Soak, the Patch.
  const damp = tuftsOn().filter((tuft) => tuft.wet > 0.25 && tuft.lush > 0.3);
  const spots: number[] = [];
  const phases: number[] = [];

  for (let index = 0; index < FIREFLIES && damp.length > 0; index += 1) {
    const tuft = damp[Math.floor(random() * damp.length)];

    if (tuft) {
      const spot = toGround(tuft);
      spots.push(
        spot.x,
        ground.heightAt(spot.x, spot.z) + 0.35 + random() * 1.1,
        spot.z
      );
      phases.push(random() * 40);
    }
  }

  const lights = new BufferGeometry();
  lights.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(spots), 3)
  );
  lights.setAttribute(
    "phase",
    new BufferAttribute(new Float32Array(phases), 1)
  );

  const glown = {
    uLit: { value: 0 },
    uScale: { value: 1000 },
    uTime: { value: 0 },
  };

  const fireflies = new Points(
    lights,
    new ShaderMaterial({
      blending: AdditiveBlending,
      depthWrite: false,
      fragmentShader: GLOWN,
      transparent: true,
      uniforms: glown,
      vertexShader: GLOWING,
    })
  );

  fireflies.frustumCulled = false;
  fireflies.renderOrder = 3;

  const group = new Group();
  group.add(wingsMesh, fireflies);

  return {
    dispose: () => {
      wingsMesh.material.dispose();
      fireflies.material.dispose();
    },
    group,
    update: ({ seconds, weather, day, dark, light, scale }) => {
      flown.uTime.value = cardTime(seconds);
      // Nothing flies in the rain, and the butterflies are gone by dark.
      flown.uOut.value = weather === "rain" ? 0 : day * (1 - dark);
      flown.uLight.value.setRGB(...light);
      wingsMesh.visible = flown.uOut.value > 0.01;
      glown.uTime.value = cardTime(seconds);
      glown.uLit.value = weather === "rain" ? 0 : dark;
      glown.uScale.value = scale;
      fireflies.visible = glown.uLit.value > 0.01;
    },
  };
};
