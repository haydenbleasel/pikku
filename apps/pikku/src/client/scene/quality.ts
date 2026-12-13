/**
 * How much work goes into each frame. A laptop can afford all of it. A phone
 * cannot, and is better served by a plainer picture that keeps up.
 */

export interface Quality {
  /**
   * Whether the picture is worked on after the world is drawn: creases
   * darkened, shafts of light, glow, shimmer and grading. Without it the
   * world goes straight to the screen.
   */
  worked: boolean;
  /** Whether the worked picture has its edges smoothed. */
  smooth: boolean;
  /**
   * The most pixels across that its creases are worked out at, for each one
   * a page is measured in. They are soft, so they never need as many as the
   * picture has, and they are the dearest part of it by far.
   */
  creases: number;
  /**
   * The most pixels drawn for each one a page is measured in. Fewer are
   * drawn on a machine that cannot draw so many in time.
   */
  sharpness: number;
  /** Whether the sea shows what stands over it. */
  mirrored: boolean;
  /** How many pixels across the sun's shadows are drawn. */
  shadows: number;
  /** The share of the island's grass and flowers that is grown. */
  growth: number;
}

export type Tier = "full" | "lean" | "plain";

export const QUALITIES: Readonly<Record<Tier, Quality>> = {
  full: {
    creases: 1,
    growth: 1,
    mirrored: true,
    shadows: 4096,
    sharpness: 2,
    smooth: true,
    worked: true,
  },
  lean: {
    creases: 0.75,
    growth: 0.6,
    mirrored: true,
    shadows: 2048,
    sharpness: 1.5,
    smooth: false,
    worked: true,
  },
  plain: {
    creases: 0,
    growth: 0.3,
    mirrored: false,
    shadows: 1024,
    sharpness: 1.25,
    smooth: false,
    worked: false,
  },
};

/** What can be told about a device before anything is drawn. */
export interface Device {
  /** How many processors it says it has. */
  cores: number;
  /** Whether it is used by touch, as a phone or a tablet is. */
  touch: boolean;
}

/** Where a device starts. It may be stepped down once it has been timed. */
export const tierFor = ({ cores, touch }: Device): Tier => {
  if (touch) {
    return cores >= 8 ? "lean" : "plain";
  }

  return cores >= 8 ? "full" : "lean";
};

/** The next tier down, or null if there is none. */
export const below = (tier: Tier): Tier | null => {
  if (tier === "full") {
    return "lean";
  }

  return tier === "lean" ? "plain" : null;
};

/** A frame slower than this, in seconds, is too slow. */
const TOO_SLOW = 1 / 28;

/** How many seconds of slow frames it takes to step down. */
const PATIENCE = 2.5;

/** Frames longer than this are a stall, not slowness, and are not counted. */
const STALL = 0.25;

export interface Pace {
  /**
   * Takes the time one frame took, in seconds, and says whether the frames
   * have now been too slow for too long.
   */
  tooSlow: (elapsed: number) => boolean;
  /**
   * Starts counting afresh. Frames are slow while a window's edge is
   * dragged, which says nothing of what the device can do.
   */
  again: () => void;
}

/** Watches how long frames take. */
export const createPace = (): Pace => {
  let slowFor = 0;

  return {
    again: () => {
      slowFor = 0;
    },
    tooSlow: (elapsed) => {
      if (elapsed <= 0 || elapsed > STALL) {
        return false;
      }

      slowFor = elapsed > TOO_SLOW ? slowFor + elapsed : 0;

      if (slowFor < PATIENCE) {
        return false;
      }

      slowFor = 0;

      return true;
    },
  };
};
