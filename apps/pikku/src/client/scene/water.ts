import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  MeshLambertMaterial,
  Vector3,
} from "three";

import type { Ground } from "./ground.ts";
import { POOL_LEVEL } from "./ground.ts";
import { METRES_PER_UNIT, POOL, toGround } from "./island.ts";
import type { Vec } from "./kit.ts";
import { TAU, cardTime, smoothstep } from "./maths.ts";
import type { Mirror } from "./mirror.ts";
import type { Rgb } from "./palette.ts";
import { POOL_WATER, SEA, SEA_DEEP, SEA_SHALLOW, blend } from "./palette.ts";

/**
 * The sea, and the pool at the Soak. The water is a thin sheet of colour
 * that lets the seabed show through in the shallows and hides it out deep,
 * with a slow swell to break its surface into facets. The sea also shows
 * what stands over it, upside down, as still water does. It rises and falls
 * with the tide, and its colours and its foam go with it: they are worked
 * out from how deep the water is where it stands now.
 */

/** How many squares the sea is across. */
const SQUARES = 150;

/** Half the width of the part with fine squares, in metres. */
const NEAR = 130;

/** How far the sea runs past that, to the horizon. */
const FAR = 2600;

/** Stretches a row of even steps so they are fine near the island. */
const spread = (step: number): number =>
  step * (NEAR + FAR * Math.abs(step) ** 5);

/** How deep the water is where the foam of the shore gives out. */
const FOAM_DEPTH = 1.1;

/** How deep the water is before it is its mid colour, and its deep one. */
const MID_DEPTH = 1.4;
const DEEP_DEPTH = 4.5;

const colourAt = (depth: number): readonly [...Rgb, number] => {
  const mid = smoothstep(depth / MID_DEPTH);
  const deep = smoothstep((depth - MID_DEPTH) / (DEEP_DEPTH - MID_DEPTH));
  const colour = blend(blend(SEA_SHALLOW, SEA, mid), SEA_DEEP, deep);

  return [...colour, 0.5 + 0.28 * mid + 0.22 * deep];
};

/** A number as the graphics card wants it written, with its point. */
const written = (value: number): string => value.toFixed(4);

/** A colour as the graphics card wants it written. */
const colourWritten = (colour: Rgb): string =>
  `vec3(${colour.map(written).join(", ")})`;

/**
 * The same sum as `colourAt`, written for the graphics card, which does it
 * afresh as the tide moves. `shoreAt` is how near the shore a depth is.
 */
const TIDAL = `
  uniform float uTide;
  attribute float depth;
  float eased(float value) {
    float t = clamp(value, 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  }
  vec4 seaAt(float deepness) {
    float mid = eased(deepness / ${written(MID_DEPTH)});
    float deep = eased(
      (deepness - ${written(MID_DEPTH)}) / ${written(DEEP_DEPTH - MID_DEPTH)}
    );
    vec3 colour = mix(
      mix(${colourWritten(SEA_SHALLOW)}, ${colourWritten(SEA)}, mid),
      ${colourWritten(SEA_DEEP)},
      deep
    );
    return vec4(colour, 0.5 + 0.28 * mid + 0.22 * deep);
  }
  float shoreAt(float deepness) {
    return 1.0 - eased(deepness / ${written(FOAM_DEPTH)});
  }
`;

const seaGeometry = (ground: Ground): BufferGeometry => {
  const across = SQUARES + 1;
  const positions = new Float32Array(across * across * 3);
  const colours = new Float32Array(across * across * 4);
  const depths = new Float32Array(across * across);

  for (let row = 0; row < across; row += 1) {
    for (let column = 0; column < across; column += 1) {
      const x = spread((column / SQUARES) * 2 - 1);
      const z = spread((row / SQUARES) * 2 - 1);
      const index = row * across + column;
      positions.set([x, 0, z], index * 3);
      const depth = -ground.heightAt(x, z);
      // Its colour at the middle of the tide, which the card works out
      // again for where the tide is.
      colours.set(colourAt(depth), index * 4);
      depths[index] = depth;
    }
  }

  const corners: number[] = [];

  for (let row = 0; row < SQUARES; row += 1) {
    for (let column = 0; column < SQUARES; column += 1) {
      const a = row * across + column;
      const b = a + 1;
      const c = a + across + 1;
      const d = a + across;
      corners.push(a, d, b, b, d, c);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("color", new BufferAttribute(colours, 4));
  geometry.setAttribute("depth", new BufferAttribute(depths, 1));
  geometry.setIndex(corners);
  geometry.computeVertexNormals();

  return geometry;
};

const POOL_SIDES = 14;

/** How much of its bed the pool hides, in its middle and at its edge. */
const POOL_MIDDLE = 0.78;
const POOL_EDGE = 0.3;

const poolGeometry = (): BufferGeometry => {
  const middle = toGround(POOL);
  const positions: number[] = [];
  const colours: number[] = [];

  const rim = (index: number): readonly [number, number, number] => {
    const angle = (index / POOL_SIDES) * TAU;

    return [
      middle.x + Math.cos(angle) * POOL.radiusX * METRES_PER_UNIT * 1.05,
      POOL_LEVEL,
      middle.z + Math.sin(angle) * POOL.radiusY * METRES_PER_UNIT * 1.05,
    ];
  };

  for (let index = 0; index < POOL_SIDES; index += 1) {
    positions.push(
      middle.x,
      POOL_LEVEL,
      middle.z,
      ...rim(index + 1),
      ...rim(index)
    );
    colours.push(
      ...POOL_WATER,
      POOL_MIDDLE,
      ...SEA_SHALLOW,
      POOL_EDGE,
      ...SEA_SHALLOW,
      POOL_EDGE
    );
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3)
  );
  geometry.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(colours), 4)
  );
  geometry.computeVertexNormals();

  return geometry;
};

/** The swell, written for the graphics card. Heights are in metres. */
const SWELL = `
  uniform float uTime;
  float swell(vec2 at) {
    float near = 1.0 - smoothstep(160.0, 520.0, length(at));
    return near * 0.028 * (
      sin(at.x * 0.61 + uTime * 0.9) +
      sin(at.y * 0.47 - uTime * 0.7) +
      sin((at.x + at.y) * 0.29 + uTime * 0.55)
    );
  }
`;

/** Where each point of the water is, and how near the shore. */
const PLACED = `
  varying float vShore;
  varying vec3 vSeaAt;
`;

/**
 * The foam where the sea meets the shore: a white edge that laps in and
 * out, and a line or two that roll in towards it.
 */
const FOAMED = `
  uniform float uTime;
  uniform vec3 uSunWay;
  uniform vec3 uGlint;
  varying float vShore;
  varying vec3 vSeaAt;
`;

const FOAM = `
  float lap = vShore + sin(uTime * 0.7 + vSeaAt.x * 0.35 + vSeaAt.z * 0.27) * 0.018;
  float rolling = fract(vShore * 2.3 - uTime * 0.1);
  float foam = max(
    smoothstep(0.95, 0.975, lap),
    smoothstep(0.3, 0.45, vShore) * (1.0 - smoothstep(0.82, 0.92, vShore)) *
      smoothstep(0.95, 0.97, rolling) * 0.5
  );
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), foam * 0.92);
  diffuseColor.a = mix(diffuseColor.a, 1.0, foam * 0.85);
`;

/**
 * The glitter of the sun on the water: each small patch of it is tipped a
 * little its own way, and flashes when it happens to face the sun.
 */
const GLITTER = `
  vec3 eyeWay = normalize(cameraPosition - vSeaAt);
  vec2 patchAt = floor(vSeaAt.xz * 5.0);
  float tipOne = fract(sin(dot(patchAt, vec2(127.1, 311.7))) * 43758.5453);
  float tipTwo = fract(sin(dot(patchAt, vec2(269.5, 183.3))) * 43758.5453);
  float beat = 0.5 + 0.5 * sin(uTime * (1.4 + tipOne * 2.6) + tipTwo * 6.283);
  vec3 tipped = normalize(vec3((tipOne - 0.5) * 0.34, 1.0, (tipTwo - 0.5) * 0.34));
  float glint = pow(max(dot(tipped, normalize(uSunWay + eyeWay)), 0.0), 900.0);
  outgoingLight += uGlint * glint * beat;
`;

/** Where each point of the sea is in the mirror's picture. */
const MIRRORED_AT = `
  uniform mat4 uMirrorMatrix;
  varying vec4 vMirror;
`;

/**
 * Lays the mirror's picture over the sea. The water shows more of it the
 * more nearly it is looked along, and each facet of the swell shows it from
 * a little to one side, which is what breaks a reflection up.
 */
const MIRRORED = `
  uniform sampler2D uMirror;
  uniform float uShine;
  varying vec4 vMirror;
`;

const MIRROR = `
  vec3 level = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float along = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
  vec2 aside = (normal - level).xy * 0.5;
  vec4 mirrored = texture2DProj(
    uMirror,
    vec4(vMirror.xy + aside * vMirror.w, vMirror.zw)
  );
  float shine = uShine * mix(0.3, 1.0, along * along);
  outgoingLight = outgoingLight * (1.0 - mirrored.a * shine) + mirrored.rgb * shine;
  diffuseColor.a = mix(diffuseColor.a, 1.0, mirrored.a * shine * 0.8);
`;

/** How much of each colour the water keeps after dark. */
const AFTER_DARK: Rgb = [0.4, 0.5, 0.74];

/** What the water is told each frame. */
export interface Tide {
  /** Drives the swell. It only ever needs to keep going up. */
  seconds: number;
  /** How high the sea stands above its middle height, in metres. */
  level: number;
  /** How dark it is, from 0 to 1, which dulls the water. */
  dark: number;
  /** How much the sea shows of what is over it, from 0 to 1. */
  shine: number;
  /** The way to the sun, and the colour of its glitter on the water. */
  towardsSun: Vec;
  glint: Rgb;
}

export interface Water {
  sea: Mesh<BufferGeometry, MeshLambertMaterial>;
  pool: Mesh<BufferGeometry, MeshLambertMaterial>;
  update: (tide: Tide) => void;
}

export const createWater = (ground: Ground, mirror: Mirror): Water => {
  const time = { value: 0 };
  const tide = { value: 0 };
  const shine = { value: 0 };
  const sunWay = { value: new Vector3(0, 1, 0) };
  const glint = { value: new Color(0, 0, 0) };

  const sheet = (mirrored: boolean): MeshLambertMaterial => {
    const material = new MeshLambertMaterial({
      flatShading: true,
      transparent: true,
      vertexColors: true,
    });

    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = time;
      shader.uniforms.uSunWay = sunWay;
      shader.uniforms.uGlint = glint;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${SWELL}\n${PLACED}`)
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          transformed.y += swell(position.xz);
          vShore = ${mirrored ? "shoreAt(depth + uTide)" : "0.0"};
          vSeaAt = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${FOAMED}`)
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>\n${FOAM}`
        )
        .replace(
          "#include <opaque_fragment>",
          `${GLITTER}\n#include <opaque_fragment>`
        );

      if (!mirrored) {
        return;
      }

      shader.uniforms.uMirror = { value: mirror.texture };
      shader.uniforms.uMirrorMatrix = { value: mirror.matrix };
      shader.uniforms.uShine = shine;
      shader.uniforms.uTide = tide;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>\n${MIRRORED_AT}\n${TIDAL}`
        )
        .replace(
          "#include <color_vertex>",
          "#include <color_vertex>\nvColor = seaAt(depth + uTide);"
        )
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvMirror = uMirrorMatrix * modelMatrix * vec4(position, 1.0);"
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${MIRRORED}`)
        .replace(
          "#include <opaque_fragment>",
          `${MIRROR}\n#include <opaque_fragment>`
        );
    };

    // The two sheets are built from the same code, which is all that is
    // looked at to tell whether two materials can share a program.
    material.customProgramCacheKey = () => (mirrored ? "sea" : "pool");

    return material;
  };

  const open = sheet(true);
  // The sea hides nothing by being nearer: the fish are under it and are
  // drawn after it. Nothing else that is drawn later goes below its top.
  open.depthWrite = false;
  const still = sheet(false);
  const sea = new Mesh(seaGeometry(ground), open);
  sea.receiveShadow = true;
  sea.renderOrder = 1;
  const pool = new Mesh(poolGeometry(), still);
  pool.receiveShadow = true;
  pool.renderOrder = 1;

  return {
    pool,
    sea,
    update: ({
      seconds,
      level,
      dark,
      shine: shown,
      towardsSun,
      glint: colour,
    }) => {
      time.value = cardTime(seconds);
      tide.value = level;
      sea.position.y = level;
      shine.value = shown;
      sunWay.value.set(...towardsSun);
      glint.value.setRGB(...colour);

      for (const material of [open, still]) {
        material.color.setRGB(
          1 - dark * (1 - AFTER_DARK[0]),
          1 - dark * (1 - AFTER_DARK[1]),
          1 - dark * (1 - AFTER_DARK[2])
        );
      }
    },
  };
};
