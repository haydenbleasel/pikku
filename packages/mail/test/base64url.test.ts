import { describe, expect, it } from "bun:test";

import { bytesOf, fromBase64Url, toBase64Url } from "../src/base64url.ts";

describe("bytes as text", () => {
  it("writes bytes with no padding and nothing an address minds", () => {
    expect(toBase64Url(new Uint8Array([251, 255, 254]))).toBe("-__-");
    expect(toBase64Url(new Uint8Array([1]))).toBe("AQ");
    expect(toBase64Url(new Uint8Array())).toBe("");
  });

  it("reads back what it wrote", () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);

    expect(fromBase64Url(toBase64Url(bytes))).toEqual(bytes);
  });

  it("reads nothing from text that is not written this way", () => {
    expect(fromBase64Url("a+b/")).toBeNull();
    expect(fromBase64Url("AQ==")).toBeNull();
    expect(fromBase64Url("not base64!")).toBeNull();
    // One character short of anything base64 can end on.
    expect(fromBase64Url("A")).toBeNull();
  });

  it("turns text into the bytes it is sent as", () => {
    expect(bytesOf("é")).toEqual(new Uint8Array([195, 169]));
  });
});
