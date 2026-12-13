import { hashUnit } from "../../world/random.ts";
import { METRES_PER_UNIT } from "./island.ts";
import { beam, box, disc, triangle } from "./kit.ts";
import type { Vec } from "./kit.ts";
import {
  OFFICE,
  OFFICE_COUNTER,
  OFFICE_DESK,
  OFFICE_DOOR,
  OFFICE_LAMP_AT,
  OFFICE_STOOL,
  PORCH_DEPTH,
  PORCH_POST_INSET,
} from "./layout.ts";
import { TAU } from "./maths.ts";
import {
  BERRY_DARK,
  CANVAS,
  CUSHION,
  INDOORS,
  IRON,
  PAPER,
  PLASTER,
  PLASTER_SHADE,
  STEEL,
  STONE_FACE,
  STONE_PALE,
  STRAW,
  TERRACOTTA,
  TERRACOTTA_DARK,
  TIMBER,
  TIMBER_DARK,
  TIMBER_PALE,
  shade,
} from "./palette.ts";
import { lantern, pot, table, tiledRoof, tiledSlope } from "./props.ts";
import { createPiece, onGround, setDown, turnOf } from "./site.ts";
import type { Piece, Site } from "./site.ts";
import { STOOL_HEIGHT, STOOL_RADIUS } from "./stool.ts";

/**
 * The Post Office: a little plastered house with a tiled roof, and a porch
 * along its front on two posts. Under the porch are a hatch with a counter
 * to serve from, with scales and a hand stamp on it and pigeonholes behind,
 * the door with a sack of post and a parcel beside it, and a writing desk
 * with a stool. A sign with a letter on it hangs over the way in, and a
 * lamp stands on a post beside the track. It is built about its own middle
 * and on its own floor, with its front towards -z and +x to the right of
 * someone inside looking out.
 */

const HALF_WIDTH = (OFFICE.width * METRES_PER_UNIT) / 2;
const HALF_DEPTH = (OFFICE.depth * METRES_PER_UNIT) / 2;
const EAVES = 2.4;
const RIDGE = 3.3;
const FRONT = -HALF_DEPTH;

/** Where the porch's floor ends, out the front. */
const EDGE = FRONT - PORCH_DEPTH * METRES_PER_UNIT;

/** How far down the floor goes on, where the ground falls away under it. */
const FOOTING = 0.6;

/**
 * The porch's roof: how high it is where it meets the wall, tucked under
 * the eaves, how low its edge is, and how far out past the floor it comes.
 */
const PORCH_HIGH = 2.1;
const PORCH_LOW = 1.82;
const PORCH_OVERHANG = 0.3;

/** How thick a roof's sheet is under its tiles, and a rafter under that. */
const SHEET = 0.1;
const RAFTER = 0.1;

/** How wide a post of the porch is, and where the two of them stand. */
const POST = 0.14;
const POST_X = HALF_WIDTH - PORCH_POST_INSET * METRES_PER_UNIT;
const POST_Z = EDGE + PORCH_POST_INSET * METRES_PER_UNIT;

/** How high the middle of the beam along the porch's front is. */
const BEAM = 1.69;
const BEAM_THICK = 0.13;

/** How high the top of the porch's roof is, so far out from the middle. */
const porchRoofAt = (z: number): number => {
  const lowest = EDGE - PORCH_OVERHANG;

  return (
    PORCH_LOW + ((z - lowest) / (FRONT - lowest)) * (PORCH_HIGH - PORCH_LOW)
  );
};

/** How high the middle of a rafter is there, up under the roof's sheet. */
const rafterAt = (z: number): number => porchRoofAt(z) - SHEET - RAFTER / 2;

const shell = (piece: Piece): void => {
  // The floor, under the house and the porch alike: a step up all round.
  box(
    piece.solid,
    [0, -FOOTING, (HALF_DEPTH + EDGE) / 2],
    [HALF_WIDTH * 2 + 0.2, FOOTING, HALF_DEPTH - EDGE + 0.2],
    { side: STONE_FACE, top: STONE_PALE }
  );
  box(piece.solid, [0, 0, 0], [HALF_WIDTH * 2, EAVES, HALF_DEPTH * 2], {
    side: PLASTER,
    top: PLASTER_SHADE,
  });
  // A course of stone round the foot of the walls.
  box(
    piece.solid,
    [0, 0, 0],
    [HALF_WIDTH * 2 + 0.1, 0.28, HALF_DEPTH * 2 + 0.1],
    { side: STONE_FACE, top: STONE_PALE }
  );

  // The gable at each end, between the walls and the roof, with a window
  // in the wall under it.
  for (const side of [-1, 1]) {
    const x = side * HALF_WIDTH;

    const corners: readonly [Vec, Vec, Vec] = [
      [x, EAVES, -HALF_DEPTH],
      [x, EAVES, HALF_DEPTH],
      [x, RIDGE - 0.1, 0],
    ];

    triangle(piece.solid, corners[0], corners[1], corners[2], PLASTER);
    triangle(piece.solid, corners[0], corners[2], corners[1], PLASTER);
    box(
      piece.glass,
      [side * (HALF_WIDTH + 0.01), 1.1, 0.2],
      [0.04, 0.7, 0.8],
      INDOORS
    );
    box(
      piece.solid,
      [side * (HALF_WIDTH + 0.02), 1, 0.2],
      [0.1, 0.1, 1],
      TIMBER
    );
  }

  tiledRoof(piece.solid, {
    depth: HALF_DEPTH * 2 + 1,
    eaves: EAVES - 0.12,
    ridge: RIDGE,
    width: HALF_WIDTH * 2 + 0.7,
  });
};

/** How far along the front each rafter of the porch is. */
const RAFTERS = [-POST_X, -POST_X / 3, POST_X / 3, POST_X] as const;

/**
 * The porch: a tiled roof that comes out from under the eaves, on a beam
 * carried by a post at each front corner. Nothing stands between the two.
 */
const porch = (piece: Piece): void => {
  const half = HALF_WIDTH + 0.35;

  tiledSlope(
    piece.solid,
    [
      [-half, PORCH_HIGH, FRONT],
      [half, PORCH_HIGH, FRONT],
    ],
    [
      [-half, PORCH_LOW, EDGE - PORCH_OVERHANG],
      [half, PORCH_LOW, EDGE - PORCH_OVERHANG],
    ]
  );

  for (const side of [-1, 1]) {
    box(piece.solid, [side * POST_X, 0, POST_Z], [POST, BEAM, POST], TIMBER);
    // A brace from each post up to the beam.
    beam(
      piece.solid,
      [side * POST_X, BEAM - 0.44, POST_Z],
      [side * (POST_X - 0.42), BEAM - 0.03, POST_Z],
      0.07,
      TIMBER_DARK
    );
  }

  beam(
    piece.solid,
    [-HALF_WIDTH - 0.2, BEAM, POST_Z],
    [HALF_WIDTH + 0.2, BEAM, POST_Z],
    BEAM_THICK,
    TIMBER_DARK
  );

  for (const x of RAFTERS) {
    beam(
      piece.solid,
      [x, rafterAt(FRONT), FRONT],
      [x, rafterAt(POST_Z), POST_Z],
      RAFTER,
      TIMBER
    );
  }
};

/** How far along the front the hatch is, and how high its counter's top. */
const HATCH_AT = OFFICE_COUNTER.across * METRES_PER_UNIT;
const COUNTER_TOP = 0.56;

/** How far out from the wall the counter comes, and how far in through it. */
const COUNTER_OUT = OFFICE_COUNTER.out * METRES_PER_UNIT;
const COUNTER_IN = 0.05;

/** How wide the hatch is, and how tall. */
const HATCH_WIDE = 1.3;
const HATCH_TALL = 1;

/**
 * The pigeonholes on the wall behind the counter, seen through the hatch:
 * how many across and up, and how big each is.
 */
const HOLES_ACROSS = 4;
const HOLES_UP = 2;
const HOLE_WIDE = 0.28;
const HOLE_TALL = 0.26;
const HOLES_FROM = COUNTER_TOP + 0.42;

/** How many letters lie in the fullest pigeonhole. */
const LETTERS_IN_HOLE = 3;

const pigeonholes = (piece: Piece): void => {
  const z = FRONT - 0.05;
  const left = HATCH_AT - (HOLES_ACROSS * HOLE_WIDE) / 2;

  for (let column = 0; column <= HOLES_ACROSS; column += 1) {
    box(
      piece.solid,
      [left + column * HOLE_WIDE, HOLES_FROM, z],
      [0.03, HOLES_UP * HOLE_TALL, 0.03],
      TIMBER_PALE
    );
  }

  for (let row = 0; row <= HOLES_UP; row += 1) {
    box(
      piece.solid,
      [HATCH_AT, HOLES_FROM + row * HOLE_TALL - 0.015, z],
      [HOLES_ACROSS * HOLE_WIDE + 0.03, 0.03, 0.03],
      TIMBER_PALE
    );
  }

  // Letters lying in them, a few to each and none in some.
  for (let column = 0; column < HOLES_ACROSS; column += 1) {
    for (let row = 0; row < HOLES_UP; row += 1) {
      const lying = Math.floor(
        hashUnit(column * HOLES_UP + row, 29) * (LETTERS_IN_HOLE + 1)
      );

      for (let letter = 0; letter < lying; letter += 1) {
        box(
          piece.solid,
          [
            left + (column + 0.5) * HOLE_WIDE,
            HOLES_FROM + row * HOLE_TALL + 0.015 + letter * 0.03,
            z,
          ],
          [HOLE_WIDE - 0.09, 0.022, 0.02],
          letter % 2 === 0 ? PAPER : CANVAS
        );
      }
    }
  }
};

/** A pan of the scales, hung from the end of their arm by a cord. */
const pan = (piece: Piece, [x, y, z]: Vec, drop: number): void => {
  beam(piece.solid, [x, y, z], [x, y - drop, z], 0.008, IRON);
  disc(piece.solid, [x, y - drop - 0.015, z], [0.075, 0.015], {
    side: shade(STEEL, 0.85),
    top: STEEL,
  });
};

/** How far each way the arm of the scales reaches, and how far it has tipped. */
const SCALES_ARM = 0.17;
const SCALES_TIP = 0.02;

/** The scales: an arm across the top of an upright, with a pan at each end. */
const scales = (piece: Piece, [x, y, z]: Vec): void => {
  const arm = y + 0.3;
  const light: Vec = [x - SCALES_ARM, arm + SCALES_TIP, z];
  const heavy: Vec = [x + SCALES_ARM, arm - SCALES_TIP, z];

  box(piece.solid, [x, y, z], [0.3, 0.03, 0.12], IRON);
  beam(piece.solid, [x, y + 0.03, z], [x, arm + 0.02, z], 0.03, IRON);
  beam(piece.solid, light, heavy, 0.022, IRON);
  pan(piece, light, 0.12);
  pan(piece, heavy, 0.12);

  // A weight in one pan, and the letter that outweighs it in the other.
  box(
    piece.solid,
    [light[0], light[1] - 0.12, z],
    [0.04, 0.04, 0.04],
    shade(STEEL, 0.75)
  );
  box(
    piece.solid,
    [heavy[0], heavy[1] - 0.12, z],
    [0.11, 0.018, 0.075],
    PAPER,
    0.3
  );
};

/** The hand stamp, standing beside the pad it is inked on. */
const handStamp = (piece: Piece, [x, y, z]: Vec): void => {
  box(piece.solid, [x - 0.14, y, z], [0.16, 0.025, 0.11], {
    side: IRON,
    top: BERRY_DARK,
  });
  box(piece.solid, [x + 0.06, y, z], [0.08, 0.035, 0.06], TIMBER_DARK);
  beam(
    piece.solid,
    [x + 0.06, y + 0.035, z],
    [x + 0.06, y + 0.12, z],
    0.03,
    TIMBER
  );
  box(piece.solid, [x + 0.06, y + 0.12, z], [0.055, 0.045, 0.055], TIMBER_PALE);
};

/** A few letters in a pile, each a little askew on the one under it. */
const pile = (piece: Piece, [x, y, z]: Vec, turn: number): void => {
  for (let letter = 0; letter < 3; letter += 1) {
    box(
      piece.solid,
      [x + letter * 0.01, y + letter * 0.012, z],
      [0.2, 0.012, 0.13],
      letter % 2 === 0 ? PAPER : CANVAS,
      turn + (letter - 1) * 0.25
    );
  }
};

/**
 * The hatch, dark inside by day and lit from inside after dark, with the
 * counter in it: the scales, the hand stamp and the post to be sorted on
 * top, and the pigeonholes behind.
 */
const hatch = (piece: Piece): void => {
  box(
    piece.glass,
    [HATCH_AT, COUNTER_TOP + 0.02, FRONT - 0.01],
    [HATCH_WIDE, HATCH_TALL, 0.04],
    INDOORS
  );

  for (const side of [-1, 1]) {
    const x = HATCH_AT + side * (HATCH_WIDE / 2 + 0.05);

    box(
      piece.solid,
      [x, COUNTER_TOP - 0.07, FRONT - 0.03],
      [0.1, HATCH_TALL + 0.14, 0.08],
      TIMBER
    );
    // A bracket under each end of the counter.
    beam(
      piece.solid,
      [x, COUNTER_TOP - 0.5, FRONT - 0.05],
      [x, COUNTER_TOP - 0.07, FRONT - COUNTER_OUT + 0.05],
      0.07,
      TIMBER_DARK
    );
  }

  box(
    piece.solid,
    [HATCH_AT, COUNTER_TOP + HATCH_TALL + 0.02, FRONT - 0.03],
    [HATCH_WIDE + 0.2, 0.1, 0.08],
    TIMBER
  );
  box(
    piece.solid,
    [
      HATCH_AT,
      COUNTER_TOP - 0.07,
      FRONT + COUNTER_IN - (COUNTER_OUT + COUNTER_IN) / 2,
    ],
    [HATCH_WIDE + 0.3, 0.07, COUNTER_OUT + COUNTER_IN],
    { side: TIMBER_DARK, top: TIMBER_PALE }
  );

  pigeonholes(piece);
  scales(piece, [HATCH_AT + 0.45, COUNTER_TOP, FRONT - 0.22]);
  handStamp(piece, [HATCH_AT - 0.02, COUNTER_TOP, FRONT - 0.24]);
  pile(piece, [HATCH_AT - 0.5, COUNTER_TOP, FRONT - 0.24], 0.2);
};

/** How far along the front the door is. */
const DOOR_AT = OFFICE_DOOR.across * METRES_PER_UNIT;

/** A sack, turned from a row of rings: full at the foot, and tied at the neck. */
const SACK: readonly (readonly [number, number])[] = [
  [0, 0.8],
  [0.35, 1.05],
  [0.85, 0.95],
  [1.15, 0.45],
  [1.3, 0.6],
];

const SACK_SIZE = 0.3;

/** The sack of post, with a cord round its neck and letters at its mouth. */
const sack = (piece: Piece, [x, z]: readonly [number, number]): void => {
  pot(piece.solid, [x, 0, z], SACK_SIZE, CANVAS, SACK);
  disc(
    piece.solid,
    [x, SACK_SIZE * 1.15 - 0.012, z],
    [SACK_SIZE * 0.45 + 0.012, 0.024],
    { side: TIMBER_DARK, top: TIMBER_DARK },
    6
  );

  for (let letter = 0; letter < 3; letter += 1) {
    box(
      piece.solid,
      [x + (letter - 1) * 0.05, SACK_SIZE * 1.15, z + (letter - 1) * 0.02],
      [0.13, 0.12 + letter * 0.015, 0.012],
      letter % 2 === 0 ? PAPER : CANVAS,
      0.5 * (letter - 1)
    );
  }
};

/** A point so far across and along from another, turned about the upright. */
const askew = (
  [x, z]: readonly [number, number],
  [across, along]: readonly [number, number],
  turn: number
): [number, number] => [
  x + across * Math.cos(turn) + along * Math.sin(turn),
  z - across * Math.sin(turn) + along * Math.cos(turn),
];

/** How big the parcel is: across, up and along. */
const PARCEL: Vec = [0.36, 0.26, 0.3];
const PARCEL_TURN = 0.2;

/** The parcel: brown paper tied up with string, and a label on it. */
const parcel = (piece: Piece, at: readonly [number, number]): void => {
  const [x, z] = at;
  const [wide, tall, long] = PARCEL;
  const [labelX, labelZ] = askew(at, [-0.09, 0.07], PARCEL_TURN);

  box(
    piece.solid,
    [x, 0, z],
    PARCEL,
    { side: STRAW, top: shade(STRAW, 1.06) },
    PARCEL_TURN
  );
  box(
    piece.solid,
    [x, tall, z],
    [wide + 0.012, 0.008, 0.03],
    TERRACOTTA_DARK,
    PARCEL_TURN
  );
  box(
    piece.solid,
    [x, tall, z],
    [0.03, 0.008, long + 0.012],
    TERRACOTTA_DARK,
    PARCEL_TURN
  );
  box(
    piece.solid,
    [labelX, tall, labelZ],
    [0.1, 0.006, 0.07],
    PAPER,
    PARCEL_TURN
  );
};

/**
 * How far to either side of the door's middle the sack and the parcel
 * stand, and how far out from the wall. The sack is out past the bracket
 * under the near end of the counter, which it would otherwise stand in.
 */
const SACK_OFF = 0.8;
const SACK_OUT = 0.5;
const PARCEL_OFF = 0.8;
const PARCEL_OUT = 0.3;

/** The door, with a slot for letters in it, and what stands beside it. */
const door = (piece: Piece): void => {
  box(piece.solid, [DOOR_AT, 0, FRONT - 0.04], [0.98, 1.88, 0.1], TIMBER);
  box(piece.solid, [DOOR_AT, 0, FRONT - 0.07], [0.8, 1.78, 0.06], TIMBER_DARK);
  box(piece.glass, [DOOR_AT, 1.15, FRONT - 0.1], [0.4, 0.4, 0.012], INDOORS);
  box(piece.solid, [DOOR_AT, 0.95, FRONT - 0.1], [0.3, 0.05, 0.012], IRON);
  box(
    piece.solid,
    [DOOR_AT + 0.3, 0.8, FRONT - 0.11],
    [0.05, 0.05, 0.04],
    IRON
  );

  // The sack on the side of the door the counter is on, and the parcel on
  // the desk's side: it is the lower of the two, and the camera looks along
  // the porch over it at Pikku writing.
  sack(piece, [DOOR_AT + SACK_OFF, FRONT - SACK_OUT]);
  parcel(piece, [DOOR_AT - PARCEL_OFF, FRONT - PARCEL_OUT]);
};

/** How far along the front the desk is, how deep it is and how high. */
const DESK_AT = OFFICE_DESK.across * METRES_PER_UNIT;
const DESK_DEEP = OFFICE_DESK.out * METRES_PER_UNIT;
const DESK_WIDE = 1;

/** Low enough for Pikku's chin to be over the page, sat on the stool. */
const DESK_HEIGHT = 0.52;

/** Where the stool stands, out from the desk. */
const STOOL_X = OFFICE_STOOL.across * METRES_PER_UNIT;
const STOOL_Z = FRONT - OFFICE_STOOL.out * METRES_PER_UNIT;

/** How thick the stool's seat is, and how many legs it has. */
const SEAT_THICK = 0.06;
const STOOL_LEGS = 4;

/** The stool: a broad round seat on short legs, for a capybara to sit on. */
const stool = (piece: Piece): void => {
  const under = STOOL_HEIGHT - SEAT_THICK;

  disc(
    piece.solid,
    [STOOL_X, under, STOOL_Z],
    [STOOL_RADIUS, SEAT_THICK],
    { side: TIMBER_DARK, top: TIMBER_PALE },
    10
  );

  for (let leg = 0; leg < STOOL_LEGS; leg += 1) {
    const round = ((leg + 0.5) / STOOL_LEGS) * TAU;
    const across = Math.cos(round) * STOOL_RADIUS;
    const along = Math.sin(round) * STOOL_RADIUS;

    beam(
      piece.solid,
      [STOOL_X + across * 0.82, 0, STOOL_Z + along * 0.82],
      [STOOL_X + across * 0.68, under, STOOL_Z + along * 0.68],
      0.08,
      TIMBER_DARK
    );
  }
};

/**
 * The writing desk against the wall, with a sheet of paper where Pikku's
 * nose comes down, an inkwell with a pen in it and envelopes to one side,
 * and the stool before it.
 */
const desk = (piece: Piece): void => {
  const back = FRONT - 0.17;

  table(
    piece.solid,
    [DESK_AT, 0, FRONT - DESK_DEEP / 2],
    [DESK_WIDE, DESK_HEIGHT, DESK_DEEP],
    TIMBER
  );
  box(
    piece.solid,
    [DESK_AT, DESK_HEIGHT, FRONT - DESK_DEEP + 0.14],
    [0.24, 0.006, 0.17],
    PAPER,
    0.12
  );
  pot(piece.solid, [DESK_AT - 0.34, DESK_HEIGHT, back], 0.045, IRON, [
    [0, 0.9],
    [0.7, 1],
    [1, 0.6],
  ]);
  beam(
    piece.solid,
    [DESK_AT - 0.34, DESK_HEIGHT + 0.03, back],
    [DESK_AT - 0.25, DESK_HEIGHT + 0.21, back + 0.06],
    [0.012, 0.03],
    PAPER
  );
  pile(piece, [DESK_AT + 0.3, DESK_HEIGHT, back], -0.3);
  stool(piece);
};

/** How tall the sign's board is, and how far under the beam it hangs. */
const SIGN_TALL = 0.34;
const SIGN_TOP = BEAM - BEAM_THICK / 2 - 0.03;
const SIGN_LOW = SIGN_TOP - SIGN_TALL;

/** How wide the letter drawn on the sign is, and how tall. */
const LETTER_WIDE = 0.44;
const LETTER_TALL = 0.22;

/** A letter drawn on one face of the sign, `face` being which. */
const letterOn = (piece: Piece, face: number): void => {
  const z = POST_Z + face * 0.024;
  const low = SIGN_LOW + (SIGN_TALL - LETTER_TALL) / 2;
  const top = low + LETTER_TALL;
  const flap = shade(PAPER, 0.84);

  // The fold of its flap, down to the seal, proud of the paper.
  const corners: readonly [Vec, Vec, Vec] = [
    [-LETTER_WIDE / 2, top, z + face * 0.006],
    [LETTER_WIDE / 2, top, z + face * 0.006],
    [0, low + LETTER_TALL * 0.42, z + face * 0.006],
  ];

  box(piece.solid, [0, low, z], [LETTER_WIDE, LETTER_TALL, 0.008], PAPER);
  triangle(piece.solid, corners[0], corners[1], corners[2], flap);
  triangle(piece.solid, corners[0], corners[2], corners[1], flap);
  box(
    piece.solid,
    [0, low + LETTER_TALL * 0.42 - 0.03, z + face * 0.006],
    [0.05, 0.05, 0.012],
    TERRACOTTA
  );
};

/**
 * The sign: a board hung by two cords from the beam along the front of the
 * porch, over the way in, with a letter on both faces of it.
 */
const sign = (piece: Piece): void => {
  for (const side of [-1, 1]) {
    beam(
      piece.solid,
      [side * 0.22, BEAM, POST_Z],
      [side * 0.22, SIGN_TOP, POST_Z],
      0.016,
      IRON
    );
  }

  box(piece.solid, [0, SIGN_LOW, POST_Z], [0.64, SIGN_TALL, 0.04], {
    side: CUSHION,
    top: shade(CUSHION, 0.9),
  });
  letterOn(piece, -1);
  letterOn(piece, 1);
};

/** How high the lamp's post stands. */
const LAMP_POST = 2.35;

/**
 * The lamp beside the track: a lantern on an arm from a tall post, which
 * stands in a foot of stone. The arm reaches out towards the track.
 */
const lamp = (site: Site): void => {
  const piece = createPiece();

  box(piece.solid, [0, -0.4, 0], [0.32, 0.52, 0.32], {
    side: STONE_FACE,
    top: STONE_PALE,
  });
  beam(piece.solid, [0, 0.12, 0], [0, LAMP_POST, 0], [0.15, 0.11], TIMBER);
  beam(
    piece.solid,
    [0, LAMP_POST - 0.12, 0.1],
    [0, LAMP_POST - 0.12, -0.62],
    0.08,
    TIMBER_DARK
  );
  beam(
    piece.solid,
    [0, LAMP_POST - 0.6, 0],
    [0, LAMP_POST - 0.16, -0.4],
    0.06,
    TIMBER_DARK
  );
  lantern(piece, [0, LAMP_POST - 0.16, -0.5], 1.2);
  setDown(site, piece, onGround(site, OFFICE_LAMP_AT), turnOf(OFFICE));
};

/** Builds the Post Office, and stands its lamp beside the track. */
export const buildPostOffice = (site: Site): void => {
  const piece = createPiece();
  shell(piece);
  porch(piece);
  hatch(piece);
  door(piece);
  desk(piece);
  sign(piece);

  // It is set down on its floor, which is where Pikku stands under the porch.
  const [x, , z] = onGround(site, OFFICE.at);
  setDown(site, piece, [x, site.ground.standingAt(x, z), z], turnOf(OFFICE));
  lamp(site);
};
