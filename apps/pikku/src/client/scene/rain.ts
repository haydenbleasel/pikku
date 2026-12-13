import {
  BufferAttribute,
  BufferGeometry,
  Color,
  LineSegments,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from "three";

import type { Point } from "../../world/map.ts";
import { MAP_HEIGHT, MAP_WIDTH } from "../../world/map.ts";
import { hashUnit } from "../../world/random.ts";
import type { Weather } from "../../world/weather.ts";
import type { Ground } from "./ground.ts";
import { METRES_PER_UNIT, toGround } from "./island.ts";
import { EAVES, ROOFS, clearOf } from "./layout.ts";
import { clamp, smoothstep } from "./maths.ts";

/**
 * The rain. It falls on the whole island at once, and on the sea about it,
 * wherever the camera happens to be: every streak has a spot of its own on
 * the map and comes down on the ground there, over and over. None falls
 * under a roof.
 */

/** How far apart the streaks are, in metres: one to each square this wide. */
const APART = 1.265;

/** How far each falls, how fast, and how long a streak is, in metres. */
const FALL = 11;
const SPEED = 13;
const STREAK = 0.55;

/** How far a streak leans over, from its foot to its head, in metres. */
const LEAN = 0.06;

/** How far out to sea it rains, in metres, thinning all the way. */
const OUT_TO_SEA = 90;

/** Where a streak comes down, on the ground. */
export interface Streak {
  x: number;
  z: number;
  /** How high the ground is there, in metres. The sea is at nothing. */
  foot: number;
  /** How far through its fall it starts, from 0 to 1. */
  phase: number;
  /** Its place among the rest, from 0 to 1: the lowest are kept longest. */
  rank: number;
}

/** How far a point on the map is outside the map, in metres. */
const outToSea = (point: Point): number =>
  Math.hypot(
    Math.max(0, -point.x, point.x - MAP_WIDTH),
    Math.max(0, -point.y, point.y - MAP_HEIGHT)
  ) * METRES_PER_UNIT;

/** Whether a point on the map has a roof over it. */
export const isUnderRoof = (point: Point): boolean =>
  ROOFS.some((roof) => clearOf(roof, point) < EAVES);

/** Every streak of rain there is, and where it falls. */
export const streaksOn = (ground: Ground): Streak[] => {
  const step = APART / METRES_PER_UNIT;
  const margin = OUT_TO_SEA / METRES_PER_UNIT;
  const columns = Math.ceil((MAP_WIDTH + margin * 2) / step);
  const rows = Math.ceil((MAP_HEIGHT + margin * 2) / step);
  const streaks: Streak[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const seed = row * columns + column;

      const point = {
        x: (column + hashUnit(seed, 1)) * step - margin,
        y: (row + hashUnit(seed, 2)) * step - margin,
      };

      const out = outToSea(point);
      const kept = hashUnit(seed, 4) < 1 - smoothstep(out / OUT_TO_SEA);

      if (kept && !isUnderRoof(point)) {
        const { x, z } = toGround(point);

        streaks.push({
          foot: out > 0 ? 0 : Math.max(0, ground.heightAt(x, z)),
          phase: hashUnit(seed, 3),
          rank: hashUnit(seed, 5),
          x,
          z,
        });
      }
    }
  }

  return streaks;
};

/** How near the rain starts to thin with the camera in close, in metres. */
const THIN_FROM = 24;

/** How many times the camera's own distance away the rain starts to thin. */
const THIN_AT = 3;

/** How many times further off than that the last of it is gone. */
const GONE_AT = 2.2;

/**
 * How far back the camera is, in metres, before streaks start to be left
 * out and the rest drawn longer, and how quickly they are left out.
 */
const FEWER_FROM = 30;
const FEWER = 1;

/** How many times its length a streak is drawn at most. */
const LONGEST = 4;

/** How the rain is drawn for a camera so far from what it is looking at. */
export interface Drawn {
  /** All of it is drawn out to here from the camera, in metres. */
  thin: number;
  /** None of it is drawn from here on. */
  gone: number;
  /** The share of the streaks that is drawn at all, from 0 to 1. */
  kept: number;
  /** How many times its length each is drawn. */
  stretch: number;
}

/**
 * The rain is the same everywhere, and what changes is how much of it is
 * worth drawing. In close, far rain would only speckle the hills, so it
 * thins with distance. Pulled back, the whole island is in sight and each
 * streak is a few pixels long, so fewer are drawn and each of them longer.
 */
export const rainDrawnFrom = (distance: number): Drawn => {
  const thin = Math.max(THIN_FROM, distance * THIN_AT);
  const back = Math.max(1, distance / FEWER_FROM);

  return {
    gone: thin * GONE_AT,
    kept: back ** -FEWER,
    stretch: clamp(back, 1, LONGEST),
    thin,
  };
};

const FALLING = `
  attribute float aPhase;
  attribute float aHead;
  attribute float aRank;
  uniform float uFallen;
  uniform float uThin;
  uniform float uGone;
  uniform float uKept;
  uniform float uStretch;
  varying float vShown;
  #include <fog_pars_vertex>
  void main() {
    float fallen = fract(aPhase + uFallen);
    float head = aHead * uStretch;
    vec4 placed = modelMatrix * vec4(
      position.x + head * ${LEAN.toFixed(3)},
      position.y + (1.0 - fallen) * ${FALL.toFixed(3)} + head * ${STREAK.toFixed(3)},
      position.z,
      1.0
    );
    // Both ends of a streak are as far off as its foot is.
    float away = distance(cameraPosition, (modelMatrix * vec4(position, 1.0)).xyz);
    vShown = (1.0 - smoothstep(uThin, uGone, away)) * step(aRank, uKept);
    vec4 mvPosition = viewMatrix * placed;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const FALLEN = `
  uniform vec3 uColour;
  uniform float uOpacity;
  varying float vShown;
  #include <fog_pars_fragment>
  void main() {
    gl_FragColor = vec4(uColour, uOpacity * vShown);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

/** The colour of a streak, and how much of it shows. */
const COLOUR = new Color(0.82, 0.88, 0.95);
const OPACITY = 0.55;

const streaked = (streaks: readonly Streak[]): BufferGeometry => {
  const feet = new Float32Array(streaks.length * 6);
  const phases = new Float32Array(streaks.length * 2);
  const ranks = new Float32Array(streaks.length * 2);
  const heads = new Float32Array(streaks.length * 2);

  for (const [index, { x, z, foot, phase, rank }] of streaks.entries()) {
    feet.set([x, foot, z, x, foot, z], index * 6);
    phases.set([phase, phase], index * 2);
    ranks.set([rank, rank], index * 2);
    heads.set([0, 1], index * 2);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(feet, 3));
  geometry.setAttribute("aPhase", new BufferAttribute(phases, 1));
  geometry.setAttribute("aRank", new BufferAttribute(ranks, 1));
  geometry.setAttribute("aHead", new BufferAttribute(heads, 1));

  return geometry;
};

export interface Falling {
  /** The hour's weather. */
  weather: Weather;
  /** Drives the fall. It only ever needs to keep going up. */
  seconds: number;
  /** How far the camera is from what it is looking at, in metres. */
  distance: number;
}

export interface Rain {
  lines: LineSegments;
  /** Moves the rain on, or puts it away when it is not raining. */
  update: (falling: Falling) => void;
  dispose: () => void;
}

export const createRain = (ground: Ground): Rain => {
  const fallen = {
    uColour: { value: COLOUR.clone() },
    uFallen: { value: 0 },
    uGone: { value: 0 },
    uKept: { value: 1 },
    uOpacity: { value: OPACITY },
    uStretch: { value: 1 },
    uThin: { value: 0 },
  };

  const material = new ShaderMaterial({
    depthWrite: false,
    fog: true,
    fragmentShader: FALLEN,
    transparent: true,
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), ...fallen },
    vertexShader: FALLING,
  });

  const lines = new LineSegments(new BufferGeometry(), material);
  // A streak is moved as it is drawn, so where it is drawn is not known.
  lines.frustumCulled = false;
  // After the sea and the pool, which would otherwise be drawn over it.
  lines.renderOrder = 2;
  lines.visible = false;
  let made = false;

  return {
    dispose: () => {
      lines.geometry.dispose();
      material.dispose();
    },
    lines,
    update: ({ weather, seconds, distance }) => {
      lines.visible = weather === "rain";

      if (!lines.visible) {
        return;
      }

      // It is not worked out until the first rain, which may never come.
      if (!made) {
        lines.geometry.dispose();
        lines.geometry = streaked(streaksOn(ground));
        made = true;
      }

      const drawn = rainDrawnFrom(distance);
      fallen.uFallen.value = ((seconds * SPEED) / FALL) % 1;
      fallen.uThin.value = drawn.thin;
      fallen.uGone.value = drawn.gone;
      fallen.uKept.value = drawn.kept;
      fallen.uStretch.value = drawn.stretch;
    },
  };
};
