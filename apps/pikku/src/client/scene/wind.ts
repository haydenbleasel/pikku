import { Vector2 } from "three";
import type { Material } from "three";

import type { Weather } from "../../world/weather.ts";
import { approach, cardTime } from "./maths.ts";

/**
 * The wind. There is one over the whole island, and everything that grows
 * moves in it together: a slow lean, a swing back, and a flutter, with
 * gusts that can be watched crossing the grass.
 */

/** How hard it blows in each weather, where 1 is a full breeze. */
export const STRENGTH: Readonly<Record<Weather, number>> = {
  breezy: 1,
  clear: 0.45,
  hot: 0.22,
  rain: 0.8,
};

/** The way the wind blows, as an angle on the map: out of the west. */
const BLOWS = 0.32;

/** How quickly the wind takes up a change in the weather. */
const TAKES_UP = 0.4;

/**
 * How near the wind comes to what the weather wants before it is there. A
 * wind that only ever came nearer would never quite drop, and what sways in
 * it would go on swaying, too little to see, for minutes after it was asked
 * to be still.
 */
const THERE = 0.001;

/**
 * Moves a corner with the wind, written for the graphics card. `sway` is
 * how far the corner travels in a full breeze, in metres.
 */
const BLOWN = `
  attribute float sway;
  uniform float uGust;
  uniform vec2 uBreeze;
  vec3 blown(vec3 at, float reach) {
    float hard = length(uBreeze);
    if (reach == 0.0) {
      return vec3(0.0);
    }
    if (hard <= 0.0) {
      // With no wind at all nothing sways, and cloth hangs.
      return reach < 0.0 ? vec3(0.0, -0.55, 0.0) * -reach : vec3(0.0);
    }
    vec2 way = uBreeze / hard;
    if (reach < 0.0) {
      // Cloth: a wave runs down it with the wind, and it hangs when calm.
      // The wave goes with the last of the wind, so cloth comes to rest
      // and does not stop short.
      float run = dot(at.xz, way) * 4.6 - uGust * (5.0 + hard * 5.0);
      float wave = sin(run + at.y * 1.6) + sin(run * 0.53 + 1.7) * 0.5;
      float waving = (0.3 + hard * 0.5) * smoothstep(0.0, 0.1, hard);
      vec2 across = vec2(-way.y, way.x) * wave * waving;
      float sag = (1.0 - hard) * 0.55 - cos(run) * 0.12 * hard;
      return vec3(across.x, -sag, across.y) * -reach;
    }
    float front = dot(at.xz, way) * 0.11 - uGust * 1.1;
    float gust = 0.55 + 0.45 * sin(front) * sin(front * 0.37 + at.z * 0.05);
    float swing =
      sin(uGust * 1.7 + at.x * 0.13 + at.z * 0.09) * 0.6 +
      sin(uGust * 2.9 + at.x * 0.41 - at.z * 0.33) * 0.4;
    float flutter = sin(uGust * 7.1 + at.x * 3.1 + at.z * 2.3 + at.y * 1.7);
    float along = hard * gust * (0.62 + 0.38 * swing);
    vec2 moved = way * along + vec2(-way.y, way.x) * flutter * hard * 0.16;
    return vec3(moved.x, -length(moved) * 0.22, moved.y) * reach;
  }
`;

const ROOTED = `
  vec4 rooted = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    rooted = instanceMatrix * rooted;
  #endif
  rooted = modelMatrix * rooted;
  rooted.xyz += blown(rooted.xyz, sway);
  vec4 mvPosition = viewMatrix * rooted;
  gl_Position = projectionMatrix * mvPosition;
`;

export interface Wind {
  /** Has a material move with the wind whatever it is drawn on. */
  sway: <Kind extends Material>(material: Kind) => Kind;
  /**
   * Moves the wind on. `seconds` is the scene's clock. With `still`, the
   * wind drops to nothing whatever the weather, and nothing sways.
   */
  update: (
    weather: Weather,
    seconds: number,
    elapsed: number,
    still: boolean
  ) => void;
}

export const createWind = (): Wind => {
  const gust = { value: 0 };
  const breeze = { value: new Vector2() };
  let strength: number | null = null;

  return {
    sway: (material) => {
      const before = material.onBeforeCompile;
      material.onBeforeCompile = (shader, renderer) => {
        before.call(material, shader, renderer);
        shader.uniforms.uGust = gust;
        shader.uniforms.uBreeze = breeze;
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", `#include <common>\n${BLOWN}`)
          .replace("#include <project_vertex>", ROOTED)
          .replace(
            "#include <worldpos_vertex>",
            "vec4 worldPosition = rooted;"
          );
      };

      const key = material.customProgramCacheKey();
      material.customProgramCacheKey = () => `${key}|blown`;

      return material;
    },
    update: (weather, seconds, elapsed, still) => {
      const wanted = still ? 0 : STRENGTH[weather];

      const nearer =
        strength === null || elapsed <= 0
          ? wanted
          : strength + (wanted - strength) * approach(TAKES_UP, elapsed);

      strength = Math.abs(wanted - nearer) < THERE ? wanted : nearer;
      gust.value = cardTime(seconds);
      breeze.value.set(Math.cos(BLOWS) * strength, Math.sin(BLOWS) * strength);
    },
  };
};
