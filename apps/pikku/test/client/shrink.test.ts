import { afterEach, describe, expect, it } from "bun:test";

import { SENT_SIDE, shrinkPicture } from "../../src/client/gifts/shrink.ts";
import { PICTURE_MAX_BYTES, PICTURE_TYPE } from "../../src/world/gifts.ts";

/** What a stand-in browser was asked to do with a picture, in order. */
type Did =
  | { did: "fill"; colour: string; width: number; height: number }
  | { did: "draw"; width: number; height: number }
  | { did: "close" }
  | { did: "save"; quality: number; type: string };

interface Browser {
  /** How big the picture the visitor chose is, in pixels. */
  picture: { width: number; height: number };
  /** How many bytes each saving of it comes to, first try first. */
  saved: number[];
  /** Whether the browser has anything to draw with. */
  draws?: boolean;
}

/** A picture as the browser reads it out of a file. */
interface Picture {
  width: number;
  height: number;
  close: () => void;
}

/** What the browser draws with. */
interface Pen {
  fillStyle: string;
  fillRect: (x: number, y: number, width: number, height: number) => void;
  drawImage: (
    picture: Picture,
    x: number,
    y: number,
    width: number,
    height: number
  ) => void;
}

/** What the browser draws on, and saves as a file. */
interface Paper {
  getContext: () => Pen | null;
  convertToBlob: (how: { quality: number; type: string }) => Promise<Blob>;
}

type Reader = () => Promise<Picture>;

type PaperMaker = new (width: number, height: number) => Paper;

const GLOBALS = ["createImageBitmap", "OffscreenCanvas"] as const;

/** What the runtime has under those names, to put back after each test. */
const OWN = GLOBALS.map((name) => ({
  name,
  own: Object.getOwnPropertyDescriptor(globalThis, name),
}));

const put = (
  name: (typeof GLOBALS)[number],
  value: Reader | PaperMaker
): void => {
  Object.defineProperty(globalThis, name, { configurable: true, value });
};

/**
 * Gives the page a browser that reads any file as a picture of a size,
 * and saves it at the sizes given. It returns what the browser was asked
 * to do.
 */
const browserWith = ({ picture, saved, draws = true }: Browser): Did[] => {
  const done: Did[] = [];
  const sizes = [...saved];

  const pen: Pen = {
    drawImage: (_, x, y, width, height) => {
      done.push({ did: "draw", height: height - y, width: width - x });
    },
    fillRect: (x, y, width, height) => {
      done.push({
        colour: pen.fillStyle,
        did: "fill",
        height: height - y,
        width: width - x,
      });
    },
    fillStyle: "",
  };

  put("createImageBitmap", () =>
    Promise.resolve({
      ...picture,
      close: () => {
        done.push({ did: "close" });
      },
    })
  );

  put(
    "OffscreenCanvas",
    class implements Paper {
      readonly pen = draws ? pen : null;
      readonly sizes = sizes;

      getContext(): Pen | null {
        return this.pen;
      }

      convertToBlob({
        quality,
        type,
      }: {
        quality: number;
        type: string;
      }): Promise<Blob> {
        done.push({ did: "save", quality, type });

        return Promise.resolve(
          new Blob([new Uint8Array(this.sizes.shift() ?? 0)], { type })
        );
      }
    }
  );

  return done;
};

const CHOSEN = new Blob(["a picture"], { type: "image/png" });

describe("a picture a visitor chose, made small to send", () => {
  afterEach(() => {
    for (const { name, own } of OWN) {
      if (own) {
        Object.defineProperty(globalThis, name, own);
      } else {
        Reflect.deleteProperty(globalThis, name);
      }
    }
  });

  it("is drawn again on white, no longer than allowed along its longer side", async () => {
    const done = browserWith({
      picture: { height: 1536, width: 2048 },
      saved: [2000],
    });

    const sent = await shrinkPicture(CHOSEN);

    expect(sent?.size).toBe(2000);
    expect(sent?.type).toBe(PICTURE_TYPE);
    expect(done.slice(0, 3)).toStrictEqual([
      { colour: "#ffffff", did: "fill", height: 768, width: SENT_SIDE },
      { did: "draw", height: 768, width: SENT_SIDE },
      { did: "close" },
    ]);
  });

  it("is squeezed harder if it comes out too big the first time", async () => {
    const done = browserWith({
      picture: { height: 600, width: 800 },
      saved: [PICTURE_MAX_BYTES + 1, PICTURE_MAX_BYTES],
    });

    const sent = await shrinkPicture(CHOSEN);
    const saves = done.filter((step) => step.did === "save");

    expect(sent?.size).toBe(PICTURE_MAX_BYTES);
    expect(saves).toHaveLength(2);
    expect(saves[1]?.quality).toBeLessThan(saves[0]?.quality ?? 0);
  });

  it("is not sent at all if it is still too big after that", async () => {
    browserWith({
      picture: { height: 600, width: 800 },
      saved: [PICTURE_MAX_BYTES + 2, PICTURE_MAX_BYTES + 1],
    });

    await expect(shrinkPicture(CHOSEN)).resolves.toBeNull();
  });

  it("is not sent where the browser has nothing to draw with", async () => {
    const done = browserWith({
      draws: false,
      picture: { height: 600, width: 800 },
      saved: [2000],
    });

    await expect(shrinkPicture(CHOSEN)).resolves.toBeNull();
    expect(done).toStrictEqual([]);
  });

  it("is not sent if the browser cannot read the file as a picture", async () => {
    put("createImageBitmap", () =>
      Promise.reject(new Error("That is not a picture."))
    );

    await expect(shrinkPicture(CHOSEN)).resolves.toBeNull();
  });
});
