import { toBase64Url } from "@pikku/mail/base64url";

/** A key made up for a test, which is on no post office's roster. */
export interface TestKey {
  /** The private half, as it signs a letter. */
  key: CryptoKey;
  /** The private half as it is written down for a setting. */
  secret: string;
  /** The public half, as a roster has it. */
  half: string;
}

/** Makes a key pair, as `make-key` does for a creature. */
export const makeKey = async (): Promise<TestKey> => {
  const made = await crypto.subtle.generateKey("Ed25519", true, [
    "sign",
    "verify",
  ]);

  if (!("privateKey" in made)) {
    throw new Error("A key pair was asked for, and one key was made.");
  }

  const [secret, half] = await Promise.all([
    crypto.subtle.exportKey("pkcs8", made.privateKey),
    crypto.subtle.exportKey("raw", made.publicKey),
  ]);

  return {
    half: toBase64Url(new Uint8Array(half)),
    key: made.privateKey,
    secret: toBase64Url(new Uint8Array(secret)),
  };
};
