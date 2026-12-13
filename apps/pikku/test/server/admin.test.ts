import { describe, expect, it } from "bun:test";

import {
  SECRET_MIN_LENGTH,
  accessFor,
  happening,
  spendDays,
  tidyHappening,
} from "../../src/server/admin.ts";
import { HAPPENING_MAX_LENGTH } from "../../src/world/admin.ts";

const SECRET = "a-long-enough-secret";
const DAY = 86_400_000;

describe("who may use the admin page", () => {
  it("is whoever carries the secret", async () => {
    await expect(accessFor(`Bearer ${SECRET}`, SECRET)).resolves.toBe(
      "allowed"
    );
  });

  it("is nobody who carries another, or none", async () => {
    await expect(
      accessFor("Bearer a-long-enough-secres", SECRET)
    ).resolves.toBe("denied");
    await expect(accessFor(`Bearer ${SECRET} `, SECRET)).resolves.toBe(
      "denied"
    );
    await expect(accessFor(SECRET, SECRET)).resolves.toBe("denied");
    await expect(accessFor(null, SECRET)).resolves.toBe("denied");
  });

  it("is nobody at all when no secret worth the name is set", async () => {
    const short = "x".repeat(SECRET_MIN_LENGTH - 1);

    await expect(accessFor("Bearer ", undefined)).resolves.toBe("off");
    await expect(accessFor("Bearer undefined", undefined)).resolves.toBe("off");
    await expect(accessFor(`Bearer ${short}`, short)).resolves.toBe("off");
    await expect(accessFor("Bearer ", "")).resolves.toBe("off");
  });
});

describe("what an admin makes happen", () => {
  it("is told as one line", () => {
    expect(tidyHappening("  A crate\nwashed up\tat the Cove. ")).toStrictEqual({
      line: "A crate washed up at the Cove.",
      ok: true,
    });
  });

  it("is turned away whole when it runs long, and not cut short", () => {
    const most = "a".repeat(HAPPENING_MAX_LENGTH);

    expect(tidyHappening(`  ${most}\n`)).toStrictEqual({
      line: most,
      ok: true,
    });
    expect(tidyHappening(`${most}a`)).toStrictEqual({ ok: false, why: "long" });
  });

  it("is nothing when there are no words in it", () => {
    expect(tidyHappening(" \n ")).toStrictEqual({ ok: false, why: "empty" });
  });

  it("is news like any other", () => {
    expect(happening("A crate washed up at the Cove.", 5)).toStrictEqual({
      at: 5,
      kind: "happened",
      text: "A crate washed up at the Cove.",
    });
  });
});

describe("what was spent", () => {
  it("is laid out a day at a time, newest first", () => {
    const days = spendDays([
      { calls: 200, day_start: DAY, dollars: 0.03, kind: "mind" },
      { calls: 1, day_start: DAY, dollars: 0.02, kind: "sleep" },
      { calls: 3, day_start: 2 * DAY, dollars: 0.09, kind: "making" },
      { calls: 150, day_start: 2 * DAY, dollars: 0.02, kind: "mind" },
      { calls: 2, day_start: 2 * DAY, dollars: 0.04, kind: "reading" },
      { calls: 4, day_start: 2 * DAY, dollars: 0.01, kind: "gifts" },
    ]);

    expect(days.map((day) => day.dayStart)).toStrictEqual([2 * DAY, DAY]);
    expect(days[0]).toMatchObject({
      gifts: 0.01,
      making: 0.09,
      mind: 0.02,
      reading: 0.04,
      sleep: 0,
      turns: 150,
    });
    expect(days[0]?.total).toBeCloseTo(0.16);
    expect(days[1]).toMatchObject({ mind: 0.03, sleep: 0.02, turns: 200 });
  });

  it("is nothing when nothing was", () => {
    expect(spendDays([])).toStrictEqual([]);
  });
});
