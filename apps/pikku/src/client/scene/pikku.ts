import {
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
} from "three";

import type { ActivityKind } from "../../world/activities.ts";
import { hashUnit } from "../../world/random.ts";
import {
  beam,
  box,
  createForm,
  facingOut,
  levelRing,
  loft,
  toGeometry,
  uprightRing,
} from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import { TAU, approach, mix, smoothstep } from "./maths.ts";
import type { Rgb } from "./palette.ts";
import {
  CATCHLIGHT,
  CHARRED,
  COAT,
  COAT_EAR,
  COAT_FOOT,
  COAT_LEG,
  COAT_MUZZLE,
  EYE,
  IRON,
  SCREEN,
  SCREEN_TEXT,
  blend,
  vary,
} from "./palette.ts";

/**
 * Pikku: a russet barrel of a body on four short legs, small ears set high,
 * and a long blunt head whose muzzle is one unbroken surface, with a dark
 * bead of an eye high on each side. Pikku is built facing along x, standing
 * on the ground at the origin, and is a little under a metre and a half
 * long once it has been sized.
 */

/** How much smaller than built Pikku is drawn. */
export const PIKKU_SIZE = 0.86;

export type Stance = "walking" | "standing" | "sat" | "curled";

const SIDES = 7;

/** How far each corner of the coat is pushed about, in metres. */
const RUMPLE = 0.012;

type RingSpec = readonly [x: number, y: number, up: number, out: number];

/** The body from rump to neck: where each ring is, and how big. */
const TORSO: readonly RingSpec[] = [
  [-0.54, -0.01, 0.255, 0.24],
  [-0.38, 0, 0.325, 0.3],
  [-0.12, 0, 0.345, 0.325],
  [0.14, 0, 0.34, 0.32],
  [0.36, 0.02, 0.31, 0.29],
  [0.5, 0.06, 0.25, 0.24],
];

/** How high the middle of the body is off the ground. */
const TORSO_HEIGHT = 0.6;

/** The head from the back of the skull to the blunt end of the muzzle. */
const HEAD: readonly RingSpec[] = [
  [-0.1, 0.07, 0.22, 0.21],
  [0.05, 0.09, 0.27, 0.24],
  [0.24, 0.085, 0.268, 0.235],
  [0.44, 0.06, 0.25, 0.215],
  [0.58, 0.045, 0.225, 0.195],
  [0.645, 0.04, 0.17, 0.15],
];

/** Where the head joins the body, and turns about. */
const NECK: Vec = [0.4, 0.7, 0];

/** Rings of the head from this one on are muzzle. */
const MUZZLE_FROM = 3;

const rumpled = (points: readonly Vec[], seed: number): Vec[] =>
  points.map(([x, y, z], index): Vec => [
    x + (hashUnit(seed, index * 3) - 0.5) * 2 * RUMPLE,
    y + (hashUnit(seed, index * 3 + 1) - 0.5) * 2 * RUMPLE,
    z + (hashUnit(seed, index * 3 + 2) - 0.5) * 2 * RUMPLE,
  ]);

const barrel = (
  specs: readonly RingSpec[],
  squareness: number,
  seed: number,
  colour: (ring: number, roll: number) => Rgb
): Form => {
  const rings = specs.map(([x, y, up, out], index) =>
    rumpled(
      uprightRing([x, y, 0], up, out, {
        sides: SIDES,
        squareness,
        // Every other ring is turned half a side, so the coat is cut into
        // triangles and not into strips.
        turn: index % 2 === 0 ? 0 : 0.5,
      }),
      seed + index
    )
  );

  const form = createForm();
  loft(form, rings, {
    end: colour(specs.length - 1, 0.5),
    side: (ring, side) => colour(ring, hashUnit(seed + ring, side + 97)),
    start: colour(0, 0.5),
  });

  return facingOut(form);
};

const torsoForm = (): Form =>
  barrel(TORSO, 2.3, 101, (_, roll) => vary(COAT, roll, 0.045));

const headForm = (): Form =>
  barrel(HEAD, 3, 211, (ring, roll) =>
    vary(ring >= MUZZLE_FROM ? COAT_MUZZLE : COAT, roll, 0.035)
  );

const LEG_LENGTH = 0.36;
const LEG_SIDES = 5;

/**
 * One ring of a leg: how far above the hip it is, its reach along the body
 * and across it, how far forward it sits, and how far in towards the middle
 * of the body.
 */
type LegRing = readonly [
  y: number,
  along: number,
  across: number,
  forward: number,
  inward: number,
];

/**
 * A leg from the top down. It does not stop where it meets the body: it
 * carries on up inside as a haunch, narrowing and leaning in, so that what
 * shows is a leg growing out of the flank and never the flat top of one
 * stuck on underneath. A hind haunch is the bigger.
 */
const legRings = (hind: boolean): readonly LegRing[] => [
  [0.3, 0.13, 0.08, 0, 0.1],
  [0.14, hind ? 0.18 : 0.165, 0.125, 0, 0.035],
  [0.02, 0.15, 0.125, 0, 0.01],
  [-0.14, 0.128, 0.122, 0, 0],
  [-0.29, 0.116, 0.11, 0.012, 0],
  [-LEG_LENGTH, 0.112, 0.106, 0.02, 0],
];

/** The coat down a leg: the body's own at the haunch, darker to the foot. */
const LEG_COATS: readonly Rgb[] = [
  COAT,
  COAT,
  blend(COAT, COAT_LEG, 0.4),
  blend(COAT, COAT_LEG, 0.8),
  blend(COAT_LEG, COAT_FOOT, 0.45),
];

/** `side` is -1 for a leg on Pikku's left and 1 for one on the right. */
const legForm = (seed: number, side: number, hind: boolean): Form => {
  const rings = legRings(hind).map(
    ([y, along, across, forward, inward], index): Vec[] =>
      rumpled(
        levelRing([forward, y, -side * inward], along, across, {
          sides: LEG_SIDES,
          turn: 0.5,
        }),
        seed + index * 31
      )
  );

  const form = createForm();
  loft(form, rings, {
    end: COAT_FOOT,
    side: (index, around) =>
      vary(
        LEG_COATS[index] ?? COAT_FOOT,
        hashUnit(seed, around + index * 13),
        0.04
      ),
    start: COAT,
  });

  return facingOut(form);
};

const earForm = (seed: number): Form => {
  const form = createForm();
  loft(
    form,
    [
      levelRing([0, -0.03, 0], 0.062, 0.046, { sides: 5, squareness: 3 }),
      levelRing([-0.004, 0.05, 0], 0.066, 0.044, { sides: 5, squareness: 3 }),
      levelRing([-0.008, 0.088, 0], 0.052, 0.034, { sides: 5, squareness: 3 }),
    ],
    {
      end: COAT_EAR,
      side: (index, side) =>
        vary(COAT_EAR, hashUnit(seed, side + index * 7), 0.05),
    }
  );

  return facingOut(form);
};

/** Where each leg joins the body: front left and right, hind left and right. */
const HIPS: readonly Vec[] = [
  [0.31, LEG_LENGTH, -0.19],
  [0.31, LEG_LENGTH, 0.19],
  [-0.34, LEG_LENGTH, -0.2],
  [-0.34, LEG_LENGTH, 0.2],
];

const EYE_AT: Vec = [0.13, 0.205, 0.212];
const EYE_RADIUS = 0.054;
const EAR_AT: Vec = [-0.01, 0.335, 0.15];

/** Everything about how Pikku holds the body at one moment. */
interface Pose {
  /** How far the body is off its standing height, in metres. */
  lift: number;
  /** The body's lean: nose up is positive. And its roll. */
  pitch: number;
  roll: number;
  headPitch: number;
  headYaw: number;
  headTilt: number;
  /** How far the legs are folded away for lying down, from 0 to 1. */
  tuck: number;
  /** How far down on the haunches Pikku is sitting, from 0 to 1. */
  sit: number;
  /** How open the eyes are, from 0 to 1. */
  eyes: number;
  /** How deep each breath is, as a share of the body's size. */
  breath: number;
}

const STANDING: Pose = {
  breath: 0.012,
  eyes: 1,
  headPitch: 0,
  headTilt: 0,
  headYaw: 0,
  lift: 0,
  pitch: 0,
  roll: 0,
  sit: 0,
  tuck: 0,
};

/**
 * Sat down as a capybara sits: rump on the ground with the hind legs folded
 * under it, front legs straight, and the chest up. The body leans back about
 * the ground under its middle, and comes down by just as much as keeps the
 * front feet on the ground. The head is held level against the lean.
 */
const SAT_PITCH = 0.45;
const SAT_HEAD = -0.34;
const SAT_LIFT = -0.1;

const SAT: Partial<Pose> = {
  headPitch: SAT_HEAD,
  lift: SAT_LIFT,
  pitch: SAT_PITCH,
  sit: 1,
};

const CURLED: Pose = {
  ...STANDING,
  breath: 0.03,
  eyes: 0,
  headPitch: -0.36,
  headYaw: 0.28,
  lift: -0.27,
  tuck: 1,
};

/** How far Pikku's head comes down to the phone, as an angle. */
const PHONE_HEAD = -0.66;

/** How many steps a leg takes each second at Pikku's amble. */
const STEPS_PER_SECOND = 1.5;

/** How far a leg swings each way, in radians. */
const STRIDE = 0.42;

const wave = (seconds: number, perSecond: number, offset = 0): number =>
  Math.sin((seconds * perSecond + offset) * TAU);

/** A short pulse now and then: 1 while it lasts and 0 otherwise. */
const nowAndThen = (seconds: number, every: number, lasts: number): number =>
  seconds % every < lasts ? 1 : 0;

/** A slow look about that holds still at each end. */
const lookAbout = (seconds: number, perSecond: number): number =>
  smoothstep(wave(seconds, perSecond) * 1.6 + 0.5) * 2 - 1;

/** How Pikku holds still for each thing Pikku does standing up. */
const standingFor = (kind: ActivityKind, seconds: number): Partial<Pose> => {
  switch (kind) {
    case "eat": {
      return {
        headPitch: -0.74 + 0.1 * wave(seconds, 2.4),
        pitch: -0.06,
      };
    }

    case "drink": {
      return { headPitch: -0.92 + 0.06 * wave(seconds, 0.9), pitch: -0.08 };
    }

    case "tinker":
    case "making": {
      return {
        headPitch: -0.3 + 0.07 * wave(seconds, 1.7),
        headYaw: 0.16 * wave(seconds, 0.21),
      };
    }

    case "listen": {
      return {
        headTilt: 0.13 * wave(seconds, 0.45),
        headYaw: 0.16 * wave(seconds, 0.225),
        lift: 0.012 * Math.abs(wave(seconds, 0.9)),
      };
    }

    case "posting": {
      // Head down to the phone on the ground, with a prod of the nose at
      // it every so often: Pikku has no thumbs to write with.
      return {
        headPitch: PHONE_HEAD - 0.07 * nowAndThen(seconds, 0.9, 0.22),
        headTilt: 0.1 * smoothstep(wave(seconds, 0.06) * 3 - 1.8),
        pitch: -0.06,
      };
    }

    case "browsing": {
      return {
        headPitch: 0.04,
        headTilt: 0.2 * smoothstep(wave(seconds, 0.07) * 3 - 1.6),
      };
    }

    case "wandering":
    case "inspecting": {
      return {
        headPitch: -0.24,
        headTilt: 0.2 * wave(seconds, 0.11),
        headYaw: 0.5 * lookAbout(seconds, 0.16),
      };
    }

    case "watching": {
      // Sat down with the animals, following them about with the head.
      return {
        ...SAT,
        headPitch: SAT_HEAD + 0.04,
        headTilt: 0.1 * wave(seconds, 0.13),
        headYaw: 0.26 * lookAbout(seconds, 0.07),
      };
    }

    case "thinking": {
      // Sat still with the head a little down, and now and then a tilt.
      return {
        ...SAT,
        headPitch: SAT_HEAD - 0.12 + 0.03 * wave(seconds, 0.05),
        headTilt: 0.16 * smoothstep(wave(seconds, 0.03, 0.2) * 3 - 1.4),
        headYaw: 0.1 * lookAbout(seconds, 0.025),
      };
    }

    case "waiting": {
      // Sat quietly, with a slow look about now and then.
      return {
        ...SAT,
        headTilt: 0.12 * smoothstep(wave(seconds, 0.045, 0.3) * 4 - 2.6),
        headYaw: 0.3 * lookAbout(seconds, 0.04),
      };
    }

    case "gaze": {
      return { headPitch: 0.1, headYaw: 0.3 * lookAbout(seconds, 0.05) };
    }

    case "greet": {
      return {
        headPitch: 0.16,
        headTilt: 0.1 * wave(seconds, 0.4),
        lift: 0.03 * Math.abs(wave(seconds, 0.75)),
      };
    }

    case "paddle": {
      return {
        headPitch: 0.06,
        lift: 0.018 * wave(seconds, 0.3),
        roll: 0.02 * wave(seconds, 0.22),
      };
    }

    case "sort": {
      // Stood at the counter with the head a little down, going from one
      // pile of post to the next and nosing a letter across now and then.
      return {
        headPitch: -0.2 - 0.08 * nowAndThen(seconds, 1.6, 0.3),
        headYaw: 0.34 * lookAbout(seconds, 0.12),
      };
    }

    case "writing": {
      // Sat on the stool with the head down to the page, the nose going
      // along a line and back, and a stop to think of the next one.
      return {
        ...SAT,
        headPitch: SAT_HEAD - 0.22 + 0.03 * wave(seconds, 0.6),
        headTilt: 0.14 * smoothstep(wave(seconds, 0.04, 0.3) * 3 - 1.8),
        headYaw: 0.12 * wave(seconds, 0.15),
      };
    }

    default: {
      return {
        headTilt: 0.16 * smoothstep(wave(seconds, 0.045, 0.3) * 4 - 2.6),
        headYaw: 0.34 * lookAbout(seconds, 0.06),
      };
    }
  }
};

/** What Pikku does sat down wherever it is done, standing stance or no. */
const SITS: ReadonlySet<ActivityKind> = new Set([
  "thinking",
  "waiting",
  "watching",
  "writing",
]);

const BLINK_EVERY = 4.3;
const BLINK_LASTS = 0.13;

/**
 * How far into the time between two blinks the scene's clock begins, so
 * that a clock at nothing has Pikku's eyes open.
 */
const BLINK_BEGINS = BLINK_EVERY / 2;

const poseFor = (stance: Stance, kind: ActivityKind, seconds: number): Pose => {
  if (stance === "curled") {
    return CURLED;
  }

  const awake: Pose = {
    ...STANDING,
    eyes: 1 - nowAndThen(seconds + BLINK_BEGINS, BLINK_EVERY, BLINK_LASTS),
  };

  if (stance === "walking") {
    const step = seconds * STEPS_PER_SECOND;

    return {
      ...awake,
      headPitch: -0.04 + 0.03 * wave(step, 2, 0.1),
      lift: 0.014 * Math.cos(step * 2 * TAU),
      roll: 0.028 * wave(step, 1),
    };
  }

  const still = standingFor(kind, seconds);

  // What is done sat down is sat already, and is not lowered a second time.
  if (stance === "sat" && !SITS.has(kind)) {
    // Sat down to it: the same head, on its haunches.
    return {
      ...awake,
      ...still,
      ...SAT,
      headPitch: SAT_HEAD + (still.headPitch ?? 0),
      lift: SAT_LIFT + (still.lift ?? 0),
    };
  }

  return { ...awake, ...still };
};

const POSE_KEYS = [
  "breath",
  "eyes",
  "headPitch",
  "headTilt",
  "headYaw",
  "lift",
  "pitch",
  "roll",
  "sit",
  "tuck",
] as const satisfies readonly (keyof Pose)[];

/** How quickly Pikku settles into a new way of holding the body. */
const SETTLE_RATE = 7;

/** Eyes shut and open faster than that. */
const BLINK_RATE = 30;

export interface PikkuLook {
  stance: Stance;
  kind: ActivityKind;
  /** How steeply the ground climbs ahead of Pikku: rise over run. */
  slope: number;
}

export interface Pikku {
  /** Move and turn this to put Pikku somewhere. */
  group: Group;
  /**
   * Moves Pikku's body on. `seconds` drives the walk, the breathing and the
   * rest, and `elapsed` is how long it has been since the last call.
   */
  update: (look: PikkuLook, seconds: number, elapsed: number) => void;
}

const coatMesh = (form: Form, material: MeshLambertMaterial): Mesh => {
  const mesh = new Mesh(toGeometry(form), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  return mesh;
};

/**
 * The phone Pikku writes on: a small dark handset with a lit screen, set
 * down on the ground with its far end propped up on its stand, so that the
 * screen looks back up at Pikku. Its case is iron and not the putty of the
 * old computer, which is lost against sand and pale stone. It is built with
 * its near end at the origin, lying along x.
 */
const PHONE_LONG = 0.26;
const PHONE_WIDE = 0.15;
const PHONE_THICK = 0.024;

/** How far ahead of Pikku's middle its near end rests, where the nose comes down. */
const PHONE_AHEAD = 0.82;

/** How far the phone is tipped up off the ground, as an angle. */
const PHONE_TIP = 0.6;

/** How brightly its screen glows, lit as it is while Pikku writes. */
const PHONE_GLOW = 0.55;

/** Smaller than this, the phone is away and is not drawn. */
const PHONE_AWAY = 0.02;

const createPhone = (
  dress: (material: MeshLambertMaterial) => MeshLambertMaterial
): Group => {
  const middle = PHONE_LONG / 2;
  const handset = createForm();
  box(handset, [middle, 0, 0], [PHONE_LONG, PHONE_THICK, PHONE_WIDE], {
    side: CHARRED,
    top: IRON,
  });

  const screen = createForm();
  box(
    screen,
    [middle, PHONE_THICK, 0],
    [PHONE_LONG - 0.05, 0.005, PHONE_WIDE - 0.03],
    SCREEN
  );

  const glass = new MeshLambertMaterial({
    emissiveIntensity: PHONE_GLOW,
    vertexColors: true,
  });

  glass.emissive.setRGB(...SCREEN_TEXT);

  const tipped = new Group();
  tipped.rotation.z = PHONE_TIP;
  tipped.add(
    coatMesh(handset, dress(new MeshLambertMaterial({ vertexColors: true }))),
    new Mesh(toGeometry(screen), glass)
  );

  // The stand: a strut from the back of the phone down to the ground.
  const far = PHONE_LONG * 0.8;
  const stand = createForm();
  beam(
    stand,
    [far * Math.cos(PHONE_TIP), far * Math.sin(PHONE_TIP), 0],
    [far * Math.cos(PHONE_TIP) + 0.05, 0, 0],
    0.026,
    IRON
  );

  const phone = new Group();
  phone.add(
    tipped,
    coatMesh(stand, dress(new MeshLambertMaterial({ vertexColors: true })))
  );

  return phone;
};

/** How far the legs fold forward when Pikku lies down, front and hind. */
const TUCK_FRONT = 1.36;
const TUCK_HIND = 1.2;

/** How far the hind legs fold forward under Pikku, sat down. */
const SAT_HIND = 1.1;

/** The steepest ground Pikku leans into, as rise over run. */
const STEEPEST = 0.32;

export const createPikku = (
  dress: (material: MeshLambertMaterial) => MeshLambertMaterial = (material) =>
    material
): Pikku => {
  const coat = dress(new MeshLambertMaterial({ vertexColors: true }));
  const group = new Group();
  group.scale.setScalar(PIKKU_SIZE);

  /** Everything that leans, bobs and lies down together. */
  const frame = new Group();
  group.add(frame);

  const torso = coatMesh(torsoForm(), coat);
  torso.position.y = TORSO_HEIGHT;
  frame.add(torso);

  const legs = HIPS.map((hip, index) => {
    const leg = new Group();
    leg.position.set(...hip);
    leg.add(
      coatMesh(legForm(307 + index, Math.sign(hip[2]), index >= 2), coat)
    );
    frame.add(leg);

    return leg;
  });

  const head = new Group();
  head.position.set(...NECK);
  head.rotation.order = "YZX";
  head.add(coatMesh(headForm(), coat));
  frame.add(head);

  const eyeGlass = new MeshLambertMaterial({ color: 0xff_ff_ff });
  eyeGlass.color.setRGB(...EYE);
  const glint = new MeshBasicMaterial({ color: 0xff_ff_ff });
  glint.color.setRGB(...CATCHLIGHT);

  const eyes = [-1, 1].map((side) => {
    const eye = new Group();
    eye.position.set(EYE_AT[0], EYE_AT[1], EYE_AT[2] * side);
    const bead = new Mesh(new IcosahedronGeometry(EYE_RADIUS, 2), eyeGlass);
    bead.castShadow = true;
    const light = new Mesh(new IcosahedronGeometry(0.014, 1), glint);
    light.position.set(0.018, 0.03, 0.038 * side);
    eye.add(bead, light);
    head.add(eye);

    return eye;
  });

  const ears = [-1, 1].map((side) => {
    const ear = new Group();
    ear.position.set(EAR_AT[0], EAR_AT[1], EAR_AT[2] * side);
    ear.rotation.set(0.3 * side, 0, 0.18);
    ear.add(coatMesh(earForm(401 + side), coat));
    head.add(ear);

    return ear;
  });

  // The phone is set down on the ground, so it is no part of what leans
  // and bobs. It is added last, after everything Pikku is made of.
  const phone = createPhone(dress);
  group.add(phone);

  const pose: Pose = { ...STANDING };
  let gait = 0;
  let out = 0;

  const update = (look: PikkuLook, seconds: number, elapsed: number): void => {
    const target = poseFor(look.stance, look.kind, seconds);
    const settle = elapsed <= 0 ? 1 : approach(SETTLE_RATE, elapsed);

    for (const key of POSE_KEYS) {
      const rate =
        key === "eyes" && elapsed > 0 ? approach(BLINK_RATE, elapsed) : settle;

      pose[key] = mix(pose[key], target[key], rate);
    }

    gait = mix(gait, look.stance === "walking" ? 1 : 0, settle);

    const lean = Math.atan(Math.min(STEEPEST, Math.max(-STEEPEST, look.slope)));

    // The phone comes out when Pikku stops to write and is put away after,
    // and lies on the ground ahead however steeply that climbs.
    out = mix(out, look.kind === "posting" ? 1 : 0, settle);
    phone.visible = out > PHONE_AWAY;
    phone.scale.setScalar(out);
    phone.rotation.z = lean;

    phone.position.set(
      PHONE_AHEAD * Math.cos(lean),
      PHONE_AHEAD * Math.sin(lean),
      0
    );

    frame.position.y = pose.lift;
    frame.rotation.set(pose.roll, 0, pose.pitch + lean * (1 - pose.tuck));

    const breath = wave(seconds, 0.38) * pose.breath;
    torso.scale.set(1, 1 + breath, 1 + breath * 0.6);

    const swing = Math.sin(seconds * STEPS_PER_SECOND * TAU) * STRIDE * gait;

    for (const [index, leg] of legs.entries()) {
      const diagonal = index === 0 || index === 3 ? 1 : -1;
      const front = index < 2;
      const fold = (front ? TUCK_FRONT : TUCK_HIND) * pose.tuck;
      // Sat down, the front legs stay upright under a body that leans back,
      // and the hind legs fold away beneath it.
      const sat = (front ? -pose.pitch : SAT_HIND) * pose.sit;
      leg.rotation.z = swing * diagonal + fold + sat;
    }

    head.rotation.set(pose.headTilt, pose.headYaw, pose.headPitch);

    for (const eye of eyes) {
      eye.scale.set(1, Math.max(0.08, pose.eyes), 1);
    }

    const flick = nowAndThen(seconds, 6.7, 0.12) * 0.35 * pose.eyes;

    for (const [index, ear] of ears.entries()) {
      const side = index === 0 ? -1 : 1;
      ear.rotation.x = (0.3 + flick) * side;
    }
  };

  update({ kind: "idle", slope: 0, stance: "standing" }, 0, 0);

  return { group, update };
};
