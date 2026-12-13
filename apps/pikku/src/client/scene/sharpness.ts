/**
 * How many pixels the picture is drawn with. A frame costs more the more
 * pixels it has, so a picture that is too slow is drawn with fewer and
 * stretched to fit, and one with time to spare is drawn with more.
 *
 * What a frame costs is found by drawing a few and waiting for the graphics
 * card to finish them. The time between frames cannot say: it only ever
 * comes in whole turns of the screen, so a frame that takes a little too
 * long and one that takes twice as long look the same. Timing stops the
 * picture for a moment, so it is done as it starts, once its size has
 * stopped changing, when the tab comes back, and when frames start to come
 * late.
 */

/**
 * A frame is to be drawn within this, in seconds. A screen turns sixty
 * times a second, and the page needs some of each turn for its own work.
 */
export const BUDGET = 0.011;

/** A change aims for this share of the budget. */
const AIM = 0.85;

/** A frame quicker than this share of the budget has room for more. */
const ROOM = 0.7;

/** A frame at the fewest pixels and still this far over wants less work. */
const OVER = 1.4;

/** How many timings in a row must say so before less work is asked for. */
const AGREE = 2;

/** Sharpness is changed in steps of this. */
const STEP = 0.125;

/** The fewest pixels drawn for each one a page is measured in. */
const LEAST = 1;

/** About how many pixels a picture starts with, before it has been timed. */
const TO_START = 3_000_000;

/** How long the scene is left before it is first timed, in seconds. */
const WARM_UP = 1.5;

/** How long it is left after a change before it is timed again. */
const SETTLE = 1.5;

/** A frame that comes later than this has missed a turn of the screen. */
const LATE = 1.5 / 60;

/** A gap longer than this is a stall, such as a tab left, and is not counted. */
const STALL = 0.25;

/** How long frames are watched for before anything is made of them. */
const WATCH = 2;

/** The share of them that may be late before the picture is timed again. */
const LATE_SHARE = 0.08;

/**
 * How long late frames are left alone after a timing that found nothing to
 * change, and the longest that grows to. Something else is slowing them,
 * such as a device saving power, and timing again will not help.
 */
const HOLD = 10;
const LONGEST_HOLD = 300;

export interface Range {
  /** The fewest and the most pixels drawn for each one a page is measured in. */
  least: number;
  most: number;
}

/** What a screen and a tier allow between them. */
export const rangeFor = (screen: number, sharpest: number): Range => {
  const most = Math.min(screen, sharpest);

  return { least: Math.min(LEAST, most), most };
};

const within = ({ least, most }: Range, wanted: number): number =>
  Math.min(most, Math.max(least, wanted));

const stepped = (wanted: number): number => Math.floor(wanted / STEP) * STEP;

/** Where a picture of a size starts, in pixels for each one of the page's. */
export const startingSharpness = (
  width: number,
  height: number,
  range: Range
): number =>
  within(range, stepped(Math.sqrt(TO_START / Math.max(1, width * height))));

/**
 * The sharpness to draw at, given what a frame cost at the one it was drawn
 * at. The cost is taken to go with the number of pixels, which goes with
 * the square of the sharpness. It is the same again when the frame was
 * neither too slow nor quick enough to be worth a change.
 */
export const sharpnessFor = (
  took: number,
  sharpness: number,
  range: Range
): number => {
  const wanted = stepped(sharpness * Math.sqrt((BUDGET * AIM) / took));

  if (took > BUDGET) {
    return within(range, Math.min(wanted, sharpness - STEP));
  }

  if (took < BUDGET * ROOM) {
    return Math.max(sharpness, within(range, wanted));
  }

  return sharpness;
};

/** What a timing calls for: a new sharpness, or less work altogether. */
export type Change = { sharpness: number } | { lower: true };

export interface Tuner {
  /** How many pixels are drawn for each one of the page's, as things stand. */
  sharpness: () => number;
  /** Whether it is time to find out what a frame costs. */
  due: (seconds: number) => boolean;
  /** Takes what a frame was found to cost, in seconds, and says what to change. */
  timed: (took: number, seconds: number) => Change | null;
  /**
   * Has the picture timed again a little after this, as when its size has
   * changed. Said again before then, it waits again, so a picture is not
   * timed while its size is still changing. Frames that came late up to
   * now are not held against it: a window being dragged makes them late.
   */
  again: (seconds: number) => void;
  /**
   * Takes how long it has been since the frame before, in seconds. If
   * frames keep coming late, the picture is timed again.
   */
  frame: (gap: number, seconds: number) => void;
  /**
   * Takes what the screen now allows, as when a page is dragged from one
   * screen to a sharper or a plainer one, and gives the sharpness to draw
   * at. The picture is kept to what is allowed and timed again, as it may
   * now have room for more.
   */
  allow: (range: Range, seconds: number) => number;
}

/**
 * Decides how many pixels a picture is drawn with, from timed frames.
 * `canLower` says whether there is less work to ask for. Where there is
 * none, a picture too slow at its fewest pixels has nothing left to change,
 * and is left alone as any other with nothing to change is.
 */
export const createTuner = (
  allowed: Range,
  start: number,
  canLower = true
): Tuner => {
  let range = allowed;
  let sharpness = within(range, start);
  let next: number | null = null;
  // How many timings in a row have found nothing left to give.
  let stuck = 0;
  // The frames watched since anything was last made of them.
  let frames = 0;
  let late = 0;
  let watched = 0;
  let hold = HOLD;
  let heldUntil = 0;

  const forget = (): void => {
    frames = 0;
    late = 0;
    watched = 0;
  };

  const settle = (took: number, seconds: number): Change | null => {
    const wanted = sharpnessFor(took, sharpness, range);
    const spent = sharpness <= range.least && took > BUDGET * OVER;
    stuck = canLower && spent ? stuck + 1 : 0;
    const changing = wanted !== sharpness || stuck > 0;
    next = changing ? seconds + SETTLE : Number.POSITIVE_INFINITY;
    hold = changing ? HOLD : Math.min(LONGEST_HOLD, hold * 2);
    heldUntil = seconds + (changing ? SETTLE : hold);
    forget();

    if (stuck >= AGREE) {
      stuck = 0;

      return { lower: true };
    }

    if (wanted === sharpness) {
      return null;
    }

    sharpness = wanted;

    return { sharpness };
  };

  return {
    again: (seconds) => {
      next = seconds + SETTLE;
      forget();
    },
    allow: (now, seconds) => {
      range = now;
      sharpness = within(range, sharpness);
      stuck = 0;
      hold = HOLD;
      heldUntil = seconds + SETTLE;
      next = seconds + SETTLE;
      forget();

      return sharpness;
    },
    due: (seconds) => {
      next ??= seconds + WARM_UP;

      return seconds >= next;
    },
    frame: (gap, seconds) => {
      if (gap <= 0 || gap > STALL) {
        return;
      }

      frames += 1;
      late += gap > LATE ? 1 : 0;
      watched += gap;

      if (watched < WATCH) {
        return;
      }

      if (late > frames * LATE_SHARE && seconds >= heldUntil) {
        next = Math.min(next ?? Number.POSITIVE_INFINITY, seconds);
      }

      forget();
    },
    sharpness: () => sharpness,
    timed: settle,
  };
};
