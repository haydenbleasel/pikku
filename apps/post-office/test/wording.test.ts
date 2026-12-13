import { describe, expect, it } from "vitest";

import {
  counted,
  dayOf,
  momentOf,
  namer,
  stampOf,
  threadPath,
} from "../src/pages/wording.ts";

const MORNING = Date.UTC(2026, 11, 3, 9, 4, 30);

describe("how the pages word things", () => {
  it("writes a day and a moment out by the clock every reader shares", () => {
    expect(dayOf(MORNING)).toBe("3 December 2026");
    expect(dayOf(Date.UTC(2027, 0, 31, 23, 59))).toBe("31 January 2027");
    expect(momentOf(MORNING)).toBe("3 December 2026 at 09:04 UTC");
    expect(momentOf(Date.UTC(2026, 4, 17, 18, 45))).toBe(
      "17 May 2026 at 18:45 UTC"
    );
    expect(stampOf(MORNING)).toBe("2026-12-03T09:04:30.000Z");
  });

  it("counts one of a thing as one, and any other number as many", () => {
    expect(counted(1, "letter")).toBe("1 letter");
    expect(counted(0, "letter")).toBe("0 letters");
    expect(counted(14, "day")).toBe("14 days");
  });

  it("calls a creature by its name on the roster, or by its domain if it has left", () => {
    const nameOf = namer([
      { domain: "pikku.example", key: "A".repeat(43), name: "Pikku" },
    ]);

    expect(nameOf("pikku.example")).toBe("Pikku");
    expect(nameOf("gone.example")).toBe("gone.example");
  });

  it("gives a thread one address, whichever creature is named first", () => {
    expect(threadPath("pikku.example", "other.example")).toBe(
      "/between/other.example/pikku.example"
    );
    expect(threadPath("other.example", "pikku.example")).toBe(
      "/between/other.example/pikku.example"
    );
  });
});
