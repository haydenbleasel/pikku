import { beam, box, createForm, add, facingOut, loft } from "./kit.ts";
import type { Vec } from "./kit.ts";
import {
  INDOORS,
  POWER_LIGHT,
  PUTTY,
  PUTTY_KEYS,
  PUTTY_SHADE,
  SCREEN,
  SCREEN_TEXT,
  TERRACOTTA,
  shade,
} from "./palette.ts";
import { pot } from "./props.ts";
import type { Piece } from "./site.ts";

/**
 * The old computer: a flat case with a slot for a disk, a deep monitor
 * standing on it, a keyboard, a mouse on its cord, and somebody's cup. It
 * is built on a desk top, with its screen looking along +x, and `at` is the
 * middle of the foot of the screen's face.
 */

/** How big the monitor's face is: half its height, and half its width. */
const FACE_UP = 0.185;
const FACE_OUT = 0.235;

/** How high the monitor's foot is above the desk: the case, and its stand. */
const CASE_HEIGHT = 0.11;
const STAND_HEIGHT = 0.03;

/** One upright rectangle of the monitor's body, as a ring for lofting. */
const ringAt = (
  x: number,
  [middle, up, out]: Vec,
  z: number
): readonly Vec[] => [
  [x, middle + up, z - out],
  [x, middle + up, z + out],
  [x, middle - up, z + out],
  [x, middle - up, z - out],
];

/** The lines on the screen: how far down each is, and how long. */
const LINES: readonly (readonly [number, number])[] = [
  [0.03, 0.2],
  [0.07, 0.27],
  [0.11, 0.13],
  [0.15, 0.23],
  [0.19, 0.08],
];

const monitor = (piece: Piece, [x, y, z]: Vec): void => {
  const foot = y + CASE_HEIGHT + STAND_HEIGHT;
  const middle = foot + FACE_UP;

  // The body, which narrows towards the back as the tube inside it does.
  const body = createForm();
  loft(
    body,
    [
      ringAt(x, [middle, FACE_UP, FACE_OUT], z),
      ringAt(x - 0.12, [middle, FACE_UP, FACE_OUT], z),
      ringAt(x - 0.38, [middle - 0.02, 0.115, 0.15], z),
    ],
    {
      end: PUTTY_SHADE,
      side: (ring, side) => {
        const tone = side === 0 ? 1.04 : 0.96;

        return shade(ring === 0 ? PUTTY : PUTTY_SHADE, tone);
      },
      start: PUTTY_SHADE,
    }
  );
  add(piece.solid, facingOut(body));

  // The frame about the screen stands a little proud of it.
  const frame = shade(PUTTY, 1.03);
  box(piece.solid, [x + 0.015, middle + 0.135, z], [0.03, 0.05, 0.47], frame);
  box(piece.solid, [x + 0.015, foot, z], [0.03, 0.07, 0.47], frame);

  for (const side of [-1, 1]) {
    box(
      piece.solid,
      [x + 0.015, foot + 0.07, z + side * 0.2075],
      [0.03, 0.25, 0.055],
      frame
    );
  }

  // The screen, with a few lines of writing on it and a cursor after them.
  // Someone looking at it has +z to their left, where each line begins.
  const top = foot + 0.32;
  const left = z + 0.15;
  box(piece.glass, [x + 0.004, foot + 0.07, z], [0.012, 0.25, 0.36], SCREEN);

  for (const [down, long] of LINES) {
    box(
      piece.glass,
      [x + 0.012, top - down - 0.045, left - long / 2],
      [0.004, 0.014, long],
      SCREEN_TEXT
    );
  }

  box(
    piece.glass,
    [x + 0.012, top - 0.235, left - 0.11],
    [0.004, 0.022, 0.016],
    SCREEN_TEXT
  );

  // Its two knobs, and the light that says it is on.
  for (const along of [0.06, 0.1]) {
    box(
      piece.solid,
      [x + 0.032, foot + 0.025, z - along],
      [0.008, 0.02, 0.02],
      PUTTY_SHADE
    );
  }

  box(
    piece.glass,
    [x + 0.032, foot + 0.028, z - 0.17],
    [0.006, 0.014, 0.014],
    POWER_LIGHT
  );
};

const caseUnder = (piece: Piece, [x, y, z]: Vec): void => {
  box(piece.solid, [x - 0.18, y, z], [0.44, CASE_HEIGHT, 0.5], {
    side: PUTTY,
    top: shade(PUTTY, 1.05),
  });
  // The slot a disk goes in, the button beside it, and a light.
  box(
    piece.solid,
    [x + 0.042, y + 0.06, z + 0.09],
    [0.008, 0.012, 0.17],
    INDOORS
  );
  box(
    piece.solid,
    [x + 0.042, y + 0.03, z + 0.15],
    [0.008, 0.016, 0.03],
    PUTTY_SHADE
  );
  box(
    piece.glass,
    [x + 0.042, y + 0.035, z - 0.19],
    [0.006, 0.014, 0.014],
    POWER_LIGHT
  );
  // The stand the monitor turns on.
  box(
    piece.solid,
    [x - 0.16, y + CASE_HEIGHT, z],
    [0.2, STAND_HEIGHT, 0.24],
    PUTTY_SHADE
  );
  // The lead that runs down behind the desk.
  beam(
    piece.solid,
    [x - 0.4, y + 0.05, z + 0.16],
    [x - 0.44, y - 0.44, z + 0.2],
    0.016,
    INDOORS
  );
};

/** The rows of keys: how far forward each is, and where its gaps fall. */
const KEY_ROWS: readonly (readonly [
  number,
  readonly (readonly [number, number])[],
])[] = [
  [
    -0.052,
    [
      [-0.2, -0.06],
      [-0.045, 0.06],
      [0.075, 0.2],
    ],
  ],
  [
    -0.018,
    [
      [-0.2, -0.02],
      [-0.005, 0.2],
    ],
  ],
  [
    0.016,
    [
      [-0.2, 0.05],
      [0.065, 0.2],
    ],
  ],
  [
    0.05,
    [
      [-0.2, -0.13],
      [-0.115, 0.1],
      [0.115, 0.2],
    ],
  ],
];

const keyboard = (piece: Piece, [x, y, z]: Vec): void => {
  const at = x + 0.3;
  box(piece.solid, [at, y, z], [0.17, 0.022, 0.44], {
    side: PUTTY_SHADE,
    top: PUTTY,
  });

  for (const [forward, keys] of KEY_ROWS) {
    for (const [from, to] of keys) {
      box(
        piece.solid,
        [at + forward, y + 0.022, z + (from + to) / 2],
        [0.026, 0.012, to - from],
        PUTTY_KEYS
      );
    }
  }

  beam(
    piece.solid,
    [at - 0.085, y + 0.012, z + 0.1],
    [x + 0.04, y + 0.012, z + 0.16],
    0.012,
    PUTTY_SHADE
  );

  // The mouse, on the right of whoever sits here, and its cord.
  box(piece.solid, [at + 0.01, y, z - 0.31], [0.1, 0.028, 0.062], {
    side: PUTTY_SHADE,
    top: PUTTY,
  });
  beam(
    piece.solid,
    [at - 0.04, y + 0.014, z - 0.31],
    [x + 0.04, y + 0.014, z - 0.23],
    0.012,
    PUTTY_SHADE
  );
};

/** A cup left beside the keyboard, with a handle. */
const cup = (piece: Piece, [x, y, z]: Vec): void => {
  pot(piece.solid, [x, y, z], 0.07, TERRACOTTA, [
    [0, 0.42],
    [0.2, 0.5],
    [1.2, 0.56],
  ]);
  box(
    piece.solid,
    [x, y + 0.02, z + 0.052],
    [0.014, 0.045, 0.026],
    shade(TERRACOTTA, 0.9)
  );
};

export const setComputer = (piece: Piece, at: Vec): void => {
  caseUnder(piece, at);
  monitor(piece, at);
  keyboard(piece, at);
  cup(piece, [at[0] + 0.13, at[1], at[2] + 0.36]);
};
