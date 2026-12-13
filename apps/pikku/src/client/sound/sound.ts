import { keep, kept } from "../kept.ts";
import type { Engine } from "./engine.ts";
import { SILENCE } from "./mix.ts";
import type { Mix } from "./mix.ts";

/**
 * Whether the island can be heard, which is for whoever is looking at it to
 * say: it is silent until they ask, and what they asked for is remembered.
 * Everything that makes a sound goes through here, and nothing that does is
 * fetched until sound is first wanted.
 */

const KEY = "pikku-sound";
const ON = "on";

/**
 * What a phone takes a page's sound to be. Safari sorts it into kinds, and
 * lets a page say which. No other browser does, and TypeScript's own list
 * of what a browser has does not know of it yet.
 */
interface AudioSession {
  type: string;
}

declare global {
  interface Navigator {
    readonly audioSession?: AudioSession;
  }
}

/** The kind a video's sound is: it is heard when a phone is on silent. */
const PLAYED = "playback";

/** Whichever kind the browser would choose by itself. */
const THE_BROWSERS_OWN = "auto";

const remember = (wanted: boolean): void => {
  keep(KEY, wanted ? ON : null);
};

let on = kept(KEY) === ON;
let engine: Engine | null = null;
let starting = false;

/** The way out to the speakers while what plays through it is on its way. */
let opening: AudioContext | null = null;
let levels: Mix = SILENCE;
const listeners = new Set<() => void>();

/**
 * Says what kind of sound the island's is. An iPhone takes sound made in
 * code for the kind that goes quiet when the phone is on silent, and so it
 * was never heard on one that is. Whoever turns the sound on has asked to
 * hear it, as whoever starts a video has, so for as long as it is on it is
 * said to be the kind a video's is. A browser with no say in it is left be.
 *
 * Sound of that kind has the phone to itself: music from another app stops
 * when the island's begins.
 *
 * Safari heeds this only from a page that may ask for the microphone, which
 * nothing here ever does. The site's own `Permissions-Policy` header says no
 * page may (`scripts/finish-build.ts`), and Safari does not read that header
 * yet. If it comes to, this will do nothing until the header lets the site
 * itself ask.
 */
const claim = (kind: string): void => {
  const session = navigator.audioSession;

  if (session) {
    session.type = kind;
  }
};

/** Lets a way out go that the browser is holding back. Nobody waits for it. */
const letGo = async (context: AudioContext): Promise<void> => {
  if (context.state === "running") {
    return;
  }

  try {
    await context.resume();
  } catch {
    // It stays held, and the next click, tap or key tries again.
  }
};

/**
 * Starts the sound. A browser only lets a page make a noise from inside a
 * click, a tap or a key, so this has to be called from one, and has to open
 * the way out to the speakers before it waits for anything.
 *
 * A phone may hold a way out back even when it was opened inside a tap, and
 * lets it go only if it is asked to while that tap is still going on. So it
 * is asked at once, before anything is waited for: by the time what plays
 * through it has arrived, the tap is long over.
 *
 * Either half can fail: a browser may refuse the way out, and what plays
 * through it may not arrive. The island is then left silent, and the next
 * click, tap or key tries again, for as long as sound is wanted.
 */
const start = async (): Promise<void> => {
  if (!on || engine || starting) {
    return;
  }

  starting = true;
  let context: AudioContext | null = null;

  try {
    claim(PLAYED);
    context = new AudioContext();
    opening = context;
    void letGo(context);
    const { startEngine } = await import("./engine.ts");

    if (on) {
      const started = startEngine(context, () => {
        // What makes the sounds did not arrive. Nothing will play, so this
        // is let go of, and the next click, tap or key starts afresh.
        if (engine === started) {
          engine = null;
          started.stop();
        }
      });

      engine = started;
      engine.mix(levels);

      return;
    }
  } catch {
    // Silent for now. What was opened is closed below.
  } finally {
    starting = false;
    opening = null;
  }

  // Sound was turned off while it was starting, or it could not start.
  await context?.close();
};

/**
 * What counts as a click, a tap or a key. A finger lifted is told of twice,
 * since browsers have not always agreed on which telling lets a page make a
 * noise: older phones count `touchend`, and newer ones `pointerup`.
 */
const GESTURES = ["pointerdown", "pointerup", "touchend", "keydown"] as const;

/**
 * Sound that was on last time comes back at the first click, tap or key.
 * A browser can also hold sound back later on, as a phone does when the
 * page has been away, and the next one of those lets it go again.
 */
const onGesture = (): void => {
  if (!on) {
    return;
  }

  if (engine) {
    engine.wake();
  } else if (opening) {
    // A tap is a finger put down and then lifted, and on a phone only the
    // lift lets a page make a noise. Sound that began to start as the
    // finger went down is still on its way when it lifts, with its way out
    // held back, and this is the moment that lets it go.
    void letGo(opening);
  } else {
    void start();
  }
};

if ("addEventListener" in globalThis) {
  for (const gesture of GESTURES) {
    globalThis.addEventListener(gesture, onGesture, { passive: true });
  }
}

export const isOn = (): boolean => on;

/** Tells a listener whenever sound is turned on or off. */
export const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

/** Turns sound on or off. It has to be called from a click, a tap or a key. */
export const setSound = (wanted: boolean): void => {
  on = wanted;
  remember(wanted);

  if (wanted) {
    void start();
  } else {
    engine?.stop();
    engine = null;
    claim(THE_BROWSERS_OWN);
  }

  for (const listener of listeners) {
    listener();
  }
};

/** Says what the island sounds like now, for when there is sound. */
export const hear = (mix: Mix): void => {
  levels = mix;
  engine?.mix(mix);
};

/** A little pop: rising for something opened, falling for something shut. */
export const pop = (rising: boolean): void => {
  engine?.pop(rising);
};
