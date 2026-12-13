import { describe, expect, it } from "bun:test";

import { worldNow } from "../../src/client/live/clock-sync.ts";

describe("the viewer's clock", () => {
  it("goes by this device's clock until the server has been heard from", () => {
    expect(worldNow(null, 1, 5000)).toBe(5000);
    expect(worldNow(null, 20, 5000)).toBe(100_000);
  });

  it("counts on from what the server said, whatever this device thinks", () => {
    const sync = { heardAt: 9_000_000, serverNow: 42_000 };

    expect(worldNow(sync, 1, 9_000_000)).toBe(42_000);
    expect(worldNow(sync, 1, 9_001_500)).toBe(43_500);
  });

  it("counts on faster when the clock is sped up", () => {
    const sync = { heardAt: 9_000_000, serverNow: 42_000 };

    expect(worldNow(sync, 20, 9_001_000)).toBe(62_000);
  });
});
