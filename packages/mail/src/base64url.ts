/**
 * Bytes written as text that is safe in a header, an address or JSON:
 * base64 with `-` and `_` in place of `+` and `/`, and no padding. Keys,
 * signatures and the parts of a token are all written this way.
 */

const WRITTEN = /^[A-Za-z0-9_-]*$/u;
const PADDING = /[=]+$/u;

/** Bytes as text. */
export const toBase64Url = (bytes: Uint8Array): string => {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCodePoint(byte);
  }

  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(PADDING, "");
};

/** The bytes some text stands for, or null if it is not written this way. */
export const fromBase64Url = (text: string): Uint8Array<ArrayBuffer> | null => {
  if (!WRITTEN.test(text)) {
    return null;
  }

  try {
    const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));

    return Uint8Array.from(
      binary,
      (character) => character.codePointAt(0) ?? 0
    );
  } catch {
    return null;
  }
};

/**
 * Text as the bytes it is sent as. They are copied into bytes of their own,
 * which is what every runtime's signing and hashing will take.
 */
export const bytesOf = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(new TextEncoder().encode(text));
