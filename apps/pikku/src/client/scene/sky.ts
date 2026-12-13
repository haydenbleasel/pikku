import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from "three";

import type { Light } from "./light.ts";
import { cardTime } from "./maths.ts";
import { STAR_RIVER } from "./palette.ts";
import {
  COMES_OUT_OVER,
  FAINTEST_AFTER,
  POINTED_FROM,
  RIVER_POLE,
  makeStars,
} from "./stars.ts";

/**
 * The sky: a dome that is one colour overhead and another at the horizon,
 * with stars that come out after dark. It is carried along with the camera,
 * so it is always just as far away.
 */

const DOME_RADIUS = 3000;

const VERTEX = `
  varying vec3 vDirection;
  void main() {
    vDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * The sun is a plain bright disc with a glow about it that spreads as it
 * gets low. After dark there is the moon, which is paler and has no glow
 * to speak of. Only the lit part of it is bright: the edge of that is half
 * an oval across the face, as the edge of the light on a ball is, on the
 * right while the moon grows and on the left after. The rest of the face
 * is only just there.
 */
const FRAGMENT = `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uSun;
  uniform vec3 uSunColour;
  uniform float uDay;
  uniform vec3 uMoon;
  uniform float uMoonShown;
  uniform float uMoonTurn;
  uniform float uMoonSide;
  uniform vec3 uRiver;
  uniform vec3 uRiverColour;
  uniform float uStars;
  varying vec3 vDirection;
  void main() {
    vec3 way = normalize(vDirection);
    float height = clamp(way.y, 0.0, 1.0);
    vec3 colour = mix(uHorizon, uZenith, pow(height, 0.55));
    // The river of stars has a faint glow of its own behind it, which the
    // haze by the sea and the light of the moon both take away.
    float off = dot(way, uRiver);
    colour += uRiverColour *
      (exp(-off * off / 0.05) * smoothstep(0.02, 0.3, way.y) * uStars * uStars * 0.16);
    float near = max(dot(way, uSun), 0.0);
    float low = 1.0 - clamp(uSun.y * 1.6, 0.0, 1.0);
    float disc = smoothstep(0.99955, 0.9997, near);
    float glow =
      pow(near, 420.0) * 0.6 +
      pow(near, 48.0) * (0.1 + 0.2 * low) +
      pow(near, 6.0) * 0.1 * low;
    vec3 sun = uSunColour * (disc * 5.0 + glow * 1.6);
    float nearMoon = max(dot(way, uMoon), 0.0);
    float moonDisc = smoothstep(0.99962, 0.99972, nearMoon);
    vec3 across = normalize(cross(uMoon, vec3(0.0, 1.0, 0.0)));
    vec3 up = cross(across, uMoon);
    vec2 onFace = vec2(dot(way, across), dot(way, up)) / 0.0257;
    float edge = uMoonTurn * sqrt(max(0.0, 1.0 - onFace.y * onFace.y));
    float shown = 0.5 - 0.5 * uMoonTurn;
    // A new moon has no lit edge at all, not the sliver the sum leaves it.
    float lit =
      smoothstep(0.0, 0.1, onFace.x * uMoonSide - edge) *
      smoothstep(0.0, 0.02, shown);
    vec3 moon = vec3(0.86, 0.9, 1.0) *
      (moonDisc * mix(0.035, 1.5, lit) + pow(nearMoon, 300.0) * 0.14 * shown);
    colour += mix(moon * uMoonShown, sun, uDay);
    gl_FragColor = vec4(colour, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * A star is a point of light of a size of its own. A small one is a dot, and
 * one big enough to see the form of has four points, as a star cut from
 * paper has. Each twinkles at its own pace, most of all low in the sky where
 * there is more air to look through, and each comes out when there is light
 * enough for it: the bright ones first.
 */
const STAR_VERTEX = `
  attribute float aSize;
  attribute float aBright;
  attribute vec3 aColour;
  attribute vec2 aTwinkle;
  uniform float uShown;
  uniform float uSeconds;
  uniform float uPixels;
  varying vec3 vColour;
  varying float vLight;
  varying float vPointed;
  void main() {
    float height = normalize(position).y;
    float after = (1.0 - aBright) * ${FAINTEST_AFTER.toFixed(3)};
    float shown = smoothstep(after, after + ${COMES_OUT_OVER.toFixed(3)}, uShown);
    float clear = smoothstep(0.0, 0.16, height);
    float wave = 0.5 + 0.5 * sin(uSeconds * aTwinkle.y + aTwinkle.x);
    float twinkle = 1.0 - mix(0.55, 0.28, clear) * wave;
    vLight = shown * twinkle * mix(0.35, 1.0, clear) * mix(0.66, 1.0, pow(aBright, 0.6));
    vColour = aColour;
    vPointed = smoothstep(${(POINTED_FROM - 0.5).toFixed(3)}, ${(POINTED_FROM + 0.5).toFixed(3)}, aSize);
    gl_PointSize = aSize * uPixels;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const STAR_FRAGMENT = `
  varying vec3 vColour;
  varying float vLight;
  varying float vPointed;
  void main() {
    vec2 at = gl_PointCoord * 2.0 - 1.0;
    float dotted = 1.0 - smoothstep(0.74, 1.0, length(at));
    float pointed =
      1.0 - smoothstep(0.72, 1.0, pow(abs(at.x), 0.62) + pow(abs(at.y), 0.62));
    gl_FragColor = vec4(vColour, mix(dotted, pointed, vPointed) * vLight);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** How far off the stars are, as a part of the way to the dome. */
const STARS_AT = 0.9;

const starGeometry = (): BufferGeometry => {
  const stars = makeStars();
  const positions = new Float32Array(stars.length * 3);
  const colours = new Float32Array(stars.length * 3);
  const sizes = new Float32Array(stars.length);
  const brights = new Float32Array(stars.length);
  const twinkles = new Float32Array(stars.length * 2);

  for (const [index, star] of stars.entries()) {
    const [x, y, z] = star.towards;
    const far = DOME_RADIUS * STARS_AT;
    positions.set([x * far, y * far, z * far], index * 3);
    colours.set(star.colour, index * 3);
    sizes[index] = star.size;
    brights[index] = star.bright;
    twinkles.set([star.phase, star.rate], index * 2);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("aColour", new BufferAttribute(colours, 3));
  geometry.setAttribute("aSize", new BufferAttribute(sizes, 1));
  geometry.setAttribute("aBright", new BufferAttribute(brights, 1));
  geometry.setAttribute("aTwinkle", new BufferAttribute(twinkles, 2));

  return geometry;
};

export interface Sky {
  group: Group;
  /**
   * Colours the sky for the light there is. `seconds` is the scene's clock,
   * which the stars twinkle by.
   */
  update: (light: Light, seconds: number) => void;
}

export const createSky = (): Sky => {
  const uniforms = {
    uDay: { value: 1 },
    uHorizon: { value: new Color() },
    uMoon: { value: new Vector3(0, 1, 0) },
    uMoonShown: { value: 0 },
    uMoonSide: { value: 1 },
    uMoonTurn: { value: -1 },
    uRiver: { value: new Vector3(...RIVER_POLE) },
    uRiverColour: { value: new Color().setRGB(...STAR_RIVER) },
    uStars: { value: 0 },
    uSun: { value: new Vector3(0, 1, 0) },
    uSunColour: { value: new Color() },
    uZenith: { value: new Color() },
  };

  const dome = new Mesh(
    new SphereGeometry(DOME_RADIUS, 24, 12),
    new ShaderMaterial({
      depthWrite: false,
      fog: false,
      fragmentShader: FRAGMENT,
      side: BackSide,
      uniforms,
      vertexShader: VERTEX,
    })
  );

  dome.renderOrder = -2;

  const starLight = {
    uPixels: { value: 1 },
    uSeconds: { value: 0 },
    uShown: { value: 0 },
  };

  const stars = new Points(
    starGeometry(),
    new ShaderMaterial({
      depthWrite: false,
      fog: false,
      fragmentShader: STAR_FRAGMENT,
      transparent: true,
      uniforms: starLight,
      vertexShader: STAR_VERTEX,
    })
  );

  stars.renderOrder = -1;

  // A star is as many pixels of the page across whatever the picture is
  // drawn at, so it has to know how many of the picture's pixels that is.
  stars.onBeforeRender = (renderer) => {
    starLight.uPixels.value = renderer.getPixelRatio();
  };

  const group = new Group();
  group.add(dome, stars);

  return {
    group,
    update: (light, seconds) => {
      uniforms.uZenith.value.setRGB(...light.zenith);
      uniforms.uHorizon.value.setRGB(...light.horizon);
      uniforms.uSun.value.set(...light.towardsSun);
      uniforms.uSunColour.value.setRGB(...light.sun);
      uniforms.uDay.value = light.day;
      uniforms.uMoon.value.set(...light.towardsMoon);
      uniforms.uMoonShown.value = light.moonShown;
      // 1 with none of it lit, and -1 with all of it.
      uniforms.uMoonTurn.value = 1 - 2 * light.moon.lit;
      uniforms.uMoonSide.value = light.moon.waxing ? 1 : -1;
      uniforms.uStars.value = light.stars;
      starLight.uShown.value = light.stars;
      starLight.uSeconds.value = cardTime(seconds);
      stars.visible = light.stars > 0.01;
    },
  };
};
