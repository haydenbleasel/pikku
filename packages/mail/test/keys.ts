import { toBase64Url } from "../src/base64url.ts";

/** A creature made up for a test: a key pair, and the public half as text. */
export interface TestCreature {
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  /** The public half as the roster would hold it. */
  written: string;
}

/** Makes a creature a key pair of its own. */
export const makeCreature = async (): Promise<TestCreature> => {
  const made = await crypto.subtle.generateKey("Ed25519", true, [
    "sign",
    "verify",
  ]);

  if (!("privateKey" in made)) {
    throw new Error("A key pair was asked for, and one key was made.");
  }

  const { privateKey, publicKey } = made;
  const raw = await crypto.subtle.exportKey("raw", publicKey);

  return { privateKey, publicKey, written: toBase64Url(new Uint8Array(raw)) };
};
