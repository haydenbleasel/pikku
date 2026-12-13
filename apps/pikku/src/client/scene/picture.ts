import {
  Color,
  DepthTexture,
  HalfFloatType,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from "three";
import type { PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

import { cardTime } from "./maths.ts";
import type { Rgb } from "./palette.ts";
import type { Quality } from "./quality.ts";

/**
 * How the world becomes a picture. Drawn plainly, the world goes straight
 * to the screen. Drawn in full, it is first drawn into a picture with more
 * range than a screen has, and then worked on as a photograph would be: the
 * creases where things meet are darkened, shafts of light are laid in from
 * the sun, bright things are given a glow, the air shimmers when it is hot,
 * and the whole is graded and brought down to what a screen can show.
 */

/** What the picture needs to know about the moment, besides the world. */
export interface Moment {
  /** The way to the sun, as a unit vector, and the colour of its light. */
  towardsSun: readonly [number, number, number];
  sun: Rgb;
  /** How strongly shafts of light show, from 0 to 1. */
  shafts: number;
  /** How much the air shimmers with heat, from 0 to 1. */
  heat: number;
  /** Seconds that only ever go up, for anything that moves. */
  seconds: number;
}

export interface Picture {
  /**
   * Matches the picture to the size of the canvas, in pixels. `sharpness`
   * is how many of those there are to each one a page is measured in.
   */
  resize: (width: number, height: number, sharpness: number) => void;
  /** Draws the world as a picture on the screen. */
  draw: (moment: Moment) => void;
  dispose: () => void;
}

/** How many times each pixel's edge is sampled, to keep it smooth. */
const SAMPLES = 4;

/** The shafts are worked out at this share of the picture's size. */
const SHAFT_SHARE = 0.5;

/** How dark a deep crease goes, and the colour it goes towards. */
const CREASES = 0.82;
const CREASE_SHADE: Rgb = [0.42, 0.33, 0.3];

/** How far a crease reaches, in metres, and how finely it is worked out. */
const CREASE_REACH = 0.9;
const CREASE_SAMPLES = 8;

/** How many times each pixel of them is looked at again to smooth them. */
const CREASE_SMOOTHING = 4;

/** What glows, how much and how widely. */
const GLOW_FROM = 1;
const GLOW = 0.22;
const GLOW_SPREAD = 0.55;

const SCREEN = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/**
 * How much of the way from each point to the sun is open sky. It is what
 * makes light seem to pour past the edge of a roof or between the crowns of
 * the trees.
 */
const SHAFTS = `
  uniform sampler2D tDepth;
  uniform vec2 uSun;
  varying vec2 vUv;
  const int STEPS = 30;
  const float REACH = 0.62;
  void main() {
    vec2 toSun = uSun - vUv;
    float away = length(toSun);
    vec2 pace = toSun * min(1.0, REACH / max(away, 0.0001)) / float(STEPS);
    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    vec2 at = vUv + pace * jitter;
    float open = 0.0;
    float weight = 1.0;
    float whole = 0.0;
    for (int index = 0; index < STEPS; index += 1) {
      bool inside = at.x >= 0.0 && at.x <= 1.0 && at.y >= 0.0 && at.y <= 1.0;
      float sky = inside ? step(0.99999, texture2D(tDepth, at).x) : 1.0;
      open += sky * weight;
      whole += weight;
      weight *= 0.965;
      at += pace;
    }
    gl_FragColor = vec4(vec3(open / whole), 1.0);
  }
`;

/** The world with its creases darkened and its shafts of light laid in. */
const LIT = `
  uniform sampler2D tWorld;
  uniform sampler2D tCreases;
  uniform sampler2D tShafts;
  uniform vec3 uCreaseShade;
  uniform float uCreases;
  uniform vec3 uShaftLight;
  uniform vec2 uSun;
  uniform float uAspect;
  varying vec2 vUv;
  void main() {
    vec3 colour = texture2D(tWorld, vUv).rgb;
    float closed = 1.0 - texture2D(tCreases, vUv).r;
    colour *= 1.0 - closed * uCreases * (1.0 - uCreaseShade);
    float shaft = texture2D(tShafts, vUv).r;
    float away = length((uSun - vUv) * vec2(uAspect, 1.0));
    colour += uShaftLight * shaft * shaft / (1.0 + away * away * 2.6);
    gl_FragColor = vec4(colour, 1.0);
  }
`;

/**
 * The last step: the shimmer of hot air over what is far off, a little more
 * colour, the picture brought down to what a screen can show, its corners
 * darkened, and a grain too fine to see that keeps the sky from banding.
 */
const DEVELOP = `
  uniform sampler2D tLit;
  uniform sampler2D tDepth;
  uniform float uSeconds;
  uniform float uHeat;
  uniform float uHorizon;
  uniform float uNear;
  uniform float uFar;
  uniform float uColour;
  uniform float uPunch;
  uniform float uCorners;
  varying vec2 vUv;

  float farOff(float depth) {
    float z = depth * 2.0 - 1.0;
    return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
  }

  void main() {
    vec2 at = vUv;
    if (uHeat > 0.0) {
      float far = smoothstep(16.0, 90.0, farOff(texture2D(tDepth, vUv).x));
      float low = 1.0 - smoothstep(0.02, 0.2, abs(vUv.y - uHorizon));
      float rise = uSeconds * 1.7;
      vec2 wobble = vec2(
        sin(vUv.y * 210.0 - rise * 3.1) + sin(vUv.y * 97.0 - rise * 2.3 + vUv.x * 31.0),
        sin(vUv.x * 120.0 + rise * 1.9)
      );
      at += wobble * vec2(0.0011, 0.0005) * far * low * uHeat;
    }
    vec3 colour = texture2D(tLit, at).rgb;
    float luma = dot(colour, vec3(0.2126, 0.7152, 0.0722));
    colour = max(vec3(0.0), mix(vec3(luma), colour, uColour));
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    gl_FragColor.rgb = 0.18 * pow(max(gl_FragColor.rgb, vec3(0.0)) / 0.18, vec3(uPunch));
    vec2 out2 = (vUv - 0.5) * vec2(1.0, 0.82);
    gl_FragColor.rgb *= 1.0 - uCorners * smoothstep(0.32, 0.86, length(out2));
    #include <colorspace_fragment>
    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    gl_FragColor.rgb += (grain - 0.5) / 255.0;
  }
`;

const step = (
  fragmentShader: string,
  uniforms: ShaderMaterial["uniforms"]
): ShaderMaterial =>
  new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    fragmentShader,
    uniforms,
    vertexShader: SCREEN,
  });

/** Draws the world straight to the screen. */
const createPlain = (
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera
): Picture => ({
  dispose: () => {
    // Nothing is held.
  },
  draw: () => {
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  },
  resize: () => {
    // The renderer keeps the screen's own size.
  },
});

const createFull = (
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  quality: Quality
): Picture => {
  const world = new WebGLRenderTarget(1, 1, {
    depthTexture: new DepthTexture(1, 1),
    samples: quality.smooth ? SAMPLES : 0,
    type: HalfFloatType,
  });

  const lit = new WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    type: HalfFloatType,
  });

  const shaftTarget = new WebGLRenderTarget(1, 1, { depthBuffer: false });

  const creases = new GTAOPass(scene, camera, 1, 1, {
    depthTexture: world.depthTexture ?? undefined,
  });

  creases.updateGtaoMaterial({
    distanceExponent: 1.4,
    distanceFallOff: 1,
    radius: CREASE_REACH,
    samples: CREASE_SAMPLES,
    scale: 1.1,
    thickness: 1.2,
  });
  creases.updatePdMaterial({
    lumaPhi: 10,
    radiusExponent: 2,
    rings: 2,
    samples: CREASE_SMOOTHING,
  });
  creases.output = GTAOPass.OUTPUT.Off;

  const glow = new UnrealBloomPass(
    new Vector2(1, 1),
    GLOW,
    GLOW_SPREAD,
    GLOW_FROM
  );

  const sun = new Vector2();

  const shafts = step(SHAFTS, {
    tDepth: { value: world.depthTexture },
    uSun: { value: sun },
  });

  const lighting = step(LIT, {
    tCreases: { value: creases.pdRenderTarget.texture },
    tShafts: { value: shaftTarget.texture },
    tWorld: { value: world.texture },
    uAspect: { value: 1 },
    uCreaseShade: { value: new Color(...CREASE_SHADE) },
    uCreases: { value: CREASES },
    uShaftLight: { value: new Color() },
    uSun: { value: sun },
  });

  const develop = step(DEVELOP, {
    tDepth: { value: world.depthTexture },
    tLit: { value: lit.texture },
    uColour: { value: 1.02 },
    uCorners: { value: 0.22 },
    uFar: { value: 1 },
    uHeat: { value: 0 },
    uHorizon: { value: 0.5 },
    uNear: { value: 1 },
    uPunch: { value: 1.06 },
    uSeconds: { value: 0 },
  });

  const quad = new FullScreenQuad(shafts);

  const ahead = new Vector3();
  const towards = new Vector3();
  const seen = new Vector3();

  /** Draws one step of the work into a picture, or onto the screen. */
  const run = (
    material: ShaderMaterial,
    into: WebGLRenderTarget | null
  ): void => {
    quad.material = material;
    renderer.setRenderTarget(into);
    quad.render(renderer);
  };

  return {
    dispose: () => {
      world.dispose();
      lit.dispose();
      shaftTarget.dispose();
      creases.dispose();
      glow.dispose();
      quad.dispose();
      shafts.dispose();
      lighting.dispose();
      develop.dispose();
    },
    draw: (moment) => {
      renderer.setRenderTarget(world);
      renderer.render(scene, camera);

      // Where the sun is in the picture, and whether it is ahead at all.
      camera.getWorldDirection(ahead);
      towards.set(...moment.towardsSun);
      const facing = ahead.dot(towards);
      seen.copy(camera.position).addScaledVector(towards, 1000).project(camera);
      sun.set((seen.x + 1) / 2, (seen.y + 1) / 2);

      const strength =
        moment.shafts * Math.min(1, Math.max(0, (facing - 0.05) / 0.45));

      creases.render(renderer, lit, world, 0, false);

      if (strength > 0) {
        run(shafts, shaftTarget);
      }

      lighting.uniforms.uShaftLight?.value.setRGB(
        moment.sun[0] * strength,
        moment.sun[1] * strength,
        moment.sun[2] * strength
      );
      run(lighting, lit);
      glow.render(renderer, lit, lit, 0, false);

      // The horizon is where a level look from the camera meets the screen.
      seen
        .set(
          camera.position.x + ahead.x * 1000,
          0,
          camera.position.z + ahead.z * 1000
        )
        .project(camera);
      const { uniforms } = develop;

      if (uniforms.uHorizon && uniforms.uHeat && uniforms.uSeconds) {
        uniforms.uHorizon.value = (seen.y + 1) / 2;
        uniforms.uHeat.value = moment.heat;
        uniforms.uSeconds.value = cardTime(moment.seconds);
      }

      if (uniforms.uNear && uniforms.uFar) {
        uniforms.uNear.value = camera.near;
        uniforms.uFar.value = camera.far;
      }

      run(develop, null);
    },
    resize: (width, height, sharpness) => {
      world.setSize(width, height);
      lit.setSize(width, height);
      shaftTarget.setSize(
        Math.max(1, Math.round(width * SHAFT_SHARE)),
        Math.max(1, Math.round(height * SHAFT_SHARE))
      );
      const share = Math.min(1, quality.creases / sharpness);
      creases.setSize(
        Math.max(1, Math.round(width * share)),
        Math.max(1, Math.round(height * share))
      );
      glow.setSize(width, height);

      if (lighting.uniforms.uAspect) {
        lighting.uniforms.uAspect.value = width / Math.max(1, height);
      }
    },
  };
};

/** Whether this machine can hold a picture with more range than a screen. */
const canHoldRange = (renderer: WebGLRenderer): boolean =>
  renderer.capabilities.isWebGL2 &&
  (renderer.extensions.has("EXT_color_buffer_float") ||
    renderer.extensions.has("EXT_color_buffer_half_float"));

export const createPicture = (
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  quality: Quality
): Picture =>
  quality.worked && canHoldRange(renderer)
    ? createFull(renderer, scene, camera, quality)
    : createPlain(renderer, scene, camera);
