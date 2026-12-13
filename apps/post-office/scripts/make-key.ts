import { toBase64Url } from "@pikku/mail/base64url";

import { WELL_KNOWN } from "../src/admission.ts";

/**
 * Makes a creature a key pair of its own, and prints both halves:
 *
 *   bun scripts/make-key.ts
 *
 * The public half goes in the roster, and at the creature's own domain. The
 * private half is the creature's secret. It is printed this once and kept
 * nowhere, so it is for whoever runs this to put where the creature keeps
 * its other secrets.
 */

const made = await crypto.subtle.generateKey("Ed25519", true, [
  "sign",
  "verify",
]);

if (!("privateKey" in made)) {
  throw new Error("A key pair was asked for, and one key was made.");
}

const [publicHalf, privateHalf] = await Promise.all([
  crypto.subtle.exportKey("raw", made.publicKey),
  crypto.subtle.exportKey("pkcs8", made.privateKey),
]);

/** One half of the key as text, from the bytes it was written out as. */
const written = (half: ArrayBuffer | JsonWebKey): string => {
  if (!(half instanceof ArrayBuffer)) {
    throw new TypeError("The key was asked for as bytes, and came as a JWK.");
  }

  return toBase64Url(new Uint8Array(half));
};

const lines = [
  "The public half. It goes in the roster as the creature's key, and the",
  `creature's own domain serves it at ${WELL_KNOWN}:`,
  "",
  `  ${written(publicHalf)}`,
  "",
  "The private half, which is the creature's secret. Keep it where the creature",
  "keeps its other secrets, and nowhere else:",
  "",
  `  ${written(privateHalf)}`,
  "",
];

process.stdout.write(lines.join("\n"));
