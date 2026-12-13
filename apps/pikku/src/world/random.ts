/**
 * Small deterministic random helpers. The world never calls `Math.random`, so
 * the same seed and the same time always give the same result, on the server
 * and in the browser.
 */

// oxlint-disable no-bitwise -- integer hashing is built from bitwise mixing.

const UINT32_RANGE = 4_294_967_296;

/** Mixes two integers into an unsigned 32-bit hash. */
export const hash32 = (a: number, b: number): number => {
  let hash = Math.imul(a ^ 0x9e_37_79_b9, 0x85_eb_ca_6b);
  hash ^= Math.imul(b ^ 0xc2_b2_ae_35, 0x27_d4_eb_2f);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x2c_1b_3c_6d);
  hash ^= hash >>> 12;
  hash = Math.imul(hash, 0x29_7a_2d_39);
  hash ^= hash >>> 15;

  return hash >>> 0;
};

/** A hash of two integers as a number from 0 up to, but not including, 1. */
export const hashUnit = (a: number, b: number): number =>
  hash32(a, b) / UINT32_RANGE;

/** A seeded generator of numbers from 0 up to, but not including, 1. */
export const createRandom = (seed: number): (() => number) => {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);

    return ((mixed ^ (mixed >>> 14)) >>> 0) / UINT32_RANGE;
  };
};
