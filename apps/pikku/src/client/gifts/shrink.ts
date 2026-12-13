import { PICTURE_MAX_BYTES, PICTURE_TYPE } from "../../world/gifts.ts";

/** The longest side a picture is sent with, in pixels. */
export const SENT_SIDE = 1024;

/** How hard a picture is squeezed, and how hard if that leaves it too big. */
const QUALITY = 0.82;
const LOWER_QUALITY = 0.5;

/** How big a picture is, in pixels. */
export interface Size {
  width: number;
  height: number;
}

/** The size to draw a picture at so that neither side is longer than allowed. */
export const fitWithin = (
  width: number,
  height: number,
  side: number
): Size => {
  const scale = Math.min(1, side / Math.max(width, height, 1));

  return {
    height: Math.max(1, Math.round(height * scale)),
    width: Math.max(1, Math.round(width * scale)),
  };
};

/**
 * Redraws a picture a visitor chose as a small JPEG. Redrawing it leaves
 * behind everything that came with the file: where and when it was taken,
 * and on what. Null if the browser cannot read the picture.
 */
export const shrinkPicture = async (file: Blob): Promise<Blob | null> => {
  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });

    const size = fitWithin(bitmap.width, bitmap.height, SENT_SIDE);
    const canvas = new OffscreenCanvas(size.width, size.height);
    const ctx = canvas.getContext("2d");

    if (ctx === null) {
      return null;
    }

    // A picture with see-through parts is put on white, as a JPEG has none.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.drawImage(bitmap, 0, 0, size.width, size.height);
    bitmap.close();

    const first = await canvas.convertToBlob({
      quality: QUALITY,
      type: PICTURE_TYPE,
    });

    if (first.size <= PICTURE_MAX_BYTES) {
      return first;
    }

    const second = await canvas.convertToBlob({
      quality: LOWER_QUALITY,
      type: PICTURE_TYPE,
    });

    return second.size <= PICTURE_MAX_BYTES ? second : null;
  } catch {
    return null;
  }
};
