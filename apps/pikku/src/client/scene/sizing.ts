/**
 * When the picture is made afresh for the size its canvas has come to be.
 *
 * Making it afresh throws away what was drawn, and takes time. So it is
 * done only as a frame is about to be drawn, which puts a picture straight
 * back, and not for every size a window passes through while its edge is
 * dragged. The first size is taken up at once, and then the one the canvas
 * stops at. In between, the picture it has is stretched to fit.
 */

/** How long a canvas has to keep its size to have stopped changing, in seconds. */
export const STILL = 0.15;

/**
 * What to do as a frame is about to be drawn. `same` is nothing. `stretch`
 * is to turn the camera to the new size and draw into the picture as it
 * is, so that nothing in it is squashed. `remake` is to make the picture
 * afresh at the new size as well.
 */
export type Fitting = "same" | "stretch" | "remake";

export interface Sizing {
  /** Takes it that the canvas has come to be another size, at a time in seconds. */
  changed: (seconds: number) => void;
  /**
   * Has the picture made afresh as its next frame is drawn, whatever its
   * size is doing, as when it is to be drawn with more pixels or fewer.
   */
  press: () => void;
  /**
   * Says what to do as a frame is about to be drawn. A picture it says to
   * remake is taken to have been.
   */
  due: (seconds: number) => Fitting;
}

export const createSizing = (): Sizing => {
  // Whether the canvas may be a size the picture has not been made for.
  let stale = false;
  // Whether the picture is to be made afresh without waiting.
  let pressing = false;
  let changedAt = Number.NEGATIVE_INFINITY;

  return {
    changed: (seconds) => {
      // The first change after a still spell is taken up at once, so a
      // window that changes size once, as on being made full, is sharp
      // straight away.
      pressing ||= seconds - changedAt >= STILL;
      changedAt = seconds;
      stale = true;
    },
    due: (seconds) => {
      if (!stale) {
        return "same";
      }

      if (!pressing && seconds - changedAt < STILL) {
        return "stretch";
      }

      stale = false;
      pressing = false;

      return "remake";
    },
    press: () => {
      pressing = true;
      stale = true;
    },
  };
};
