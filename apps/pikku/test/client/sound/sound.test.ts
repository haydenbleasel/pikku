import { afterEach, describe, expect, it } from "bun:test";

import { SILENCE } from "../../../src/client/sound/mix.ts";
import type { Mix } from "../../../src/client/sound/mix.ts";
import { key, settle, withPage } from "../page.ts";
import {
  failEngine,
  failNextStart,
  holdBack,
  keepHeld,
  openSound,
  played,
  withSound,
} from "../sound-stand-in.ts";
import type { Played } from "../sound-stand-in.ts";

withPage();

withSound();

/** The name the browser keeps under whether sound was wanted. */
const KEPT = "pikku-sound";

/** A test's own levels, like none the island gives: sea, and some rain. */
const BY_THE_SEA: Mix = { ...SILENCE, rain: 0.25, surf: 0.75 };

/** What is asked for when sound starts with nothing yet said of the island. */
const STARTED: Played[] = [
  { did: "open" },
  { did: "start" },
  { did: "mix", levels: SILENCE },
];

/**
 * Has the browser refuse the way out to the speakers until it is told
 * otherwise, as one does that will not let a page make a noise.
 */
const refuseTheWayOut = () => {
  const Open = globalThis.AudioContext;
  const browser = { refusing: true };

  Object.defineProperty(globalThis, "AudioContext", {
    configurable: true,
    value: class extends Open {
      constructor() {
        if (browser.refusing) {
          throw new Error("The browser will not open the way out.");
        }

        super();
      }
    },
  });

  return browser;
};

/** A finger put down on the page, or lifted from it. */
const touch = (gesture: "pointerdown" | "pointerup"): void => {
  document.body.dispatchEvent(new PointerEvent(gesture, { bubbles: true }));
};

/** The say Safari gives a page in what kind of sound it makes. */
const safarisSay = () => {
  const session = { type: "auto" };

  Object.defineProperty(navigator, "audioSession", {
    configurable: true,
    value: session,
  });

  return session;
};

/** A finger lifted, as an older phone tells of it. */
const lift = (): void => {
  document.body.dispatchEvent(new Event("touchend", { bubbles: true }));
};

describe("the island's sound", () => {
  afterEach(() => {
    localStorage.removeItem(KEPT);
    Reflect.deleteProperty(navigator, "audioSession");
  });

  it("is off until it is asked for, whatever is tapped or pressed", async () => {
    const sound = await openSound();
    touch("pointerdown");
    touch("pointerup");
    await key("a");
    await settle();

    expect(sound.isOn()).toBeFalsy();
    expect(played).toStrictEqual([]);
  });

  it("opens the way out to the speakers at once when turned on, then starts", async () => {
    const sound = await openSound();
    sound.setSound(true);
    const atOnce = [...played];
    await settle();

    expect(atOnce).toStrictEqual([{ did: "open" }]);
    expect(played).toStrictEqual(STARTED);
    expect(sound.isOn()).toBeTruthy();
  });

  it("starts at the levels the island was last said to be at", async () => {
    const sound = await openSound();
    sound.hear(BY_THE_SEA);
    sound.setSound(true);
    await settle();

    expect(played.at(-1)).toStrictEqual({ did: "mix", levels: BY_THE_SEA });
  });

  it("passes on what the island sounds like, and each pop, while it is on", async () => {
    const sound = await openSound();
    sound.setSound(true);
    await settle();
    sound.hear(BY_THE_SEA);
    sound.pop(true);
    sound.pop(false);

    expect(played.slice(STARTED.length)).toStrictEqual([
      { did: "mix", levels: BY_THE_SEA },
      { did: "pop", rising: true },
      { did: "pop", rising: false },
    ]);
  });

  it("makes nothing of a level or a pop while it is off", async () => {
    const sound = await openSound();
    sound.hear(BY_THE_SEA);
    sound.pop(true);
    await settle();

    expect(played).toStrictEqual([]);
  });

  it("has the browser remember that it was wanted, and forget when it is not", async () => {
    const sound = await openSound();
    sound.setSound(true);
    const wanted = localStorage.getItem(KEPT);
    await settle();
    sound.setSound(false);

    expect(wanted).toBe("on");
    expect(localStorage.getItem(KEPT)).toBeNull();
  });

  it("stops when it is turned off, and is silent from then on", async () => {
    const sound = await openSound();
    sound.setSound(true);
    await settle();
    sound.setSound(false);
    sound.hear(BY_THE_SEA);
    sound.pop(false);

    expect(sound.isOn()).toBeFalsy();
    expect(played).toStrictEqual([...STARTED, { did: "stop" }]);
  });

  it("does not start again when asked for while it is already on", async () => {
    const sound = await openSound();
    sound.setSound(true);
    await settle();
    sound.setSound(true);
    await settle();

    expect(played).toStrictEqual(STARTED);
  });

  it("is left silent when the browser will not open the way out, and tries again at the next tap", async () => {
    const browser = refuseTheWayOut();
    const sound = await openSound();
    sound.setSound(true);
    await settle();
    const refused = [...played];
    browser.refusing = false;
    touch("pointerdown");
    await settle();

    expect(refused).toStrictEqual([]);
    expect(sound.isOn()).toBeTruthy();
    expect(played).toStrictEqual(STARTED);
  });

  it("lets go of the speakers when what plays through them will not start, and tries again", async () => {
    failNextStart();
    const sound = await openSound();
    sound.setSound(true);
    await settle();
    const failed = [...played];
    touch("pointerdown");
    await settle();

    expect(failed).toStrictEqual([{ did: "open" }, { did: "shut" }]);
    expect(played.slice(failed.length)).toStrictEqual(STARTED);
  });

  it("lets go of what plays when what makes its sounds never arrives, and tries again", async () => {
    const sound = await openSound();
    sound.setSound(true);
    await settle();
    failEngine();
    const failed = [...played];
    touch("pointerdown");
    await settle();

    expect(failed).toStrictEqual([...STARTED, { did: "stop" }]);
    expect(played.slice(failed.length)).toStrictEqual(STARTED);
  });

  it("makes nothing of that once the sound has been turned off", async () => {
    const sound = await openSound();
    sound.setSound(true);
    await settle();
    sound.setSound(false);
    const off = [...played];
    failEngine();

    expect(off.at(-1)).toStrictEqual({ did: "stop" });
    expect(played).toStrictEqual(off);
  });

  it("does not start twice when a tap comes while it is still starting", async () => {
    const sound = await openSound();
    sound.setSound(true);
    touch("pointerdown");
    await settle();

    expect(played).toStrictEqual(STARTED);
  });

  it("lets go of the speakers when it is turned off before it has started", async () => {
    const sound = await openSound();
    sound.setSound(true);
    sound.setSound(false);
    await settle();

    expect(played).toStrictEqual([{ did: "open" }, { did: "shut" }]);
  });

  it("comes back at the first tap or key when it was left on last time", async () => {
    localStorage.setItem(KEPT, "on");
    const sound = await openSound();
    await settle();
    const untouched = [...played];
    touch("pointerdown");
    await settle();

    expect(sound.isOn()).toBeTruthy();
    expect(untouched).toStrictEqual([]);
    expect(played).toStrictEqual(STARTED);
  });

  it("comes back at one tap on a phone, where only the lift of the finger lets a page make a noise", async () => {
    localStorage.setItem(KEPT, "on");
    await openSound();
    holdBack();
    keepHeld(1);
    // The finger goes down, which starts the sound with its way out held
    // back: asking for it to be let go does nothing yet. It lifts while what
    // plays through it is still on its way, and that asking is heard.
    touch("pointerdown");
    const down = [...played];
    touch("pointerup");
    await settle();

    expect(down).toStrictEqual([{ did: "open" }, { did: "let go" }]);
    expect(played.slice(down.length)).toStrictEqual([
      { did: "let go" },
      { did: "start" },
      { did: "mix", levels: SILENCE },
    ]);
  });

  it("is said to be sound to be played, as a video's is, for as long as it is on", async () => {
    const session = safarisSay();
    const sound = await openSound();
    const before = session.type;
    sound.setSound(true);
    const turnedOn = session.type;
    await settle();
    const playing = session.type;
    sound.setSound(false);

    expect(before).toBe("auto");
    expect(turnedOn).toBe("playback");
    expect(playing).toBe("playback");
    expect(session.type).toBe("auto");
  });

  it("is said to be that when it comes back at the first tap, having been left on", async () => {
    localStorage.setItem(KEPT, "on");
    const session = safarisSay();
    await openSound();
    await settle();
    const untouched = session.type;
    touch("pointerdown");

    expect(untouched).toBe("auto");
    expect(session.type).toBe("playback");
  });

  it("is let go inside the very tap that turns it on, before anything is waited for", async () => {
    const sound = await openSound();
    holdBack();
    sound.setSound(true);
    const inTheTap = [...played];
    await settle();

    expect(inTheTap).toStrictEqual([{ did: "open" }, { did: "let go" }]);
    expect(played.slice(inTheTap.length)).toStrictEqual([
      { did: "start" },
      { did: "mix", levels: SILENCE },
    ]);
  });

  it("is let go at the next tap when the browser would not let it go at the first", async () => {
    localStorage.setItem(KEPT, "on");
    await openSound();
    holdBack();
    keepHeld(2);
    touch("pointerdown");
    touch("pointerup");
    await settle();
    const held = [...played];
    touch("pointerdown");

    expect(held.slice(0, 3)).toStrictEqual([
      { did: "open" },
      { did: "let go" },
      { did: "let go" },
    ]);
    expect(played.slice(held.length)).toStrictEqual([{ did: "wake" }]);
  });

  it("is let go at every later tap or key, in case the browser is holding it back", async () => {
    const sound = await openSound();
    sound.setSound(true);
    await settle();
    touch("pointerdown");
    touch("pointerup");
    lift();
    await key("a");

    expect(played.slice(STARTED.length)).toStrictEqual([
      { did: "wake" },
      { did: "wake" },
      { did: "wake" },
      { did: "wake" },
    ]);
  });

  it("tells whoever is listening when it is turned on or off, until they stop", async () => {
    const sound = await openSound();
    let told = 0;

    const stop = sound.subscribe(() => {
      told += 1;
    });

    sound.setSound(true);
    sound.setSound(false);
    stop();
    sound.setSound(true);
    await settle();

    expect(told).toBe(2);
  });
});
