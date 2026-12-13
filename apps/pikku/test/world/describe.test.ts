import { describe, expect, it } from "bun:test";

import type { Activity } from "../../src/world/activities.ts";
import { DAY_MS, HOUR, MINUTE } from "../../src/world/clock.ts";
import {
  describeDoing,
  describeDone,
  describeSeen,
  describeEnergy,
  describeMood,
  describeSky,
  describeWaking,
  describeWeather,
  placeOf,
} from "../../src/world/describe.ts";
import { RESTING_MOOD } from "../../src/world/feelings.ts";

const walk: Activity = {
  endsAt: 20_000,
  kind: "walking",
  placeId: "hollow",
  route: ["hollow", "patch", "lookout"],
  startedAt: 0,
};

const nap: Activity = {
  endsAt: 30_000,
  kind: "nap",
  placeId: "hollow",
  startedAt: 0,
};

describe("describing what Pikku is doing", () => {
  it("names where a walk is heading, not where it began", () => {
    expect(placeOf(walk).id).toBe("lookout");
    expect(describeDoing(walk)).toBe("Walking to the Lookout");
    expect(describeDone(walk)).toBe("Pikku reached the Lookout.");
  });

  it("names the place where anything else happens", () => {
    expect(placeOf(nap).id).toBe("hollow");
    expect(describeDoing(nap)).toBe("Having a nap in the Hollow");
  });

  it("says that Pikku is on the phone, and where, and when it is put away", () => {
    const posting: Activity = { ...nap, kind: "posting", placeId: "cove" };

    expect(describeDoing(posting)).toBe(
      "Writing something on the phone at the Cove"
    );
    expect(describeDone(posting)).toBe("Pikku put the phone away at the Cove.");
  });

  it("says what Pikku is at in the Post Office, and when it is done", () => {
    const sorting: Activity = { ...nap, kind: "sort", placeId: "office" };
    const writing: Activity = { ...nap, kind: "writing", placeId: "office" };

    expect(describeDoing(sorting)).toBe("Sorting the post at the Post Office");
    expect(describeDone(sorting)).toBe(
      "Pikku sorted the post at the Post Office."
    );
    expect(describeDoing(writing)).toBe("Writing a letter at the Post Office");
    expect(describeDone(writing)).toBe(
      "Pikku finished a letter at the Post Office."
    );
  });

  it("names the animals Pikku is sitting with", () => {
    const watching: Activity = { ...nap, kind: "watching", placeId: "cove" };

    expect(describeDoing(watching)).toBe("Watching the fish at the Cove");
    expect(describeDone(watching)).toBe("Pikku sat with the fish at the Cove.");
  });

  it("keeps what the animals were up to for Pikku alone", () => {
    const watching: Activity = { ...nap, kind: "watching", placeId: "cove" };

    expect(describeSeen(watching, 1)).toMatch(/^\S.+\.$/u);
    expect(describeDone(watching)).not.toContain(describeSeen(watching, 1));
    expect(describeSeen(nap, 1)).toBeNull();
  });

  it("keeps what a look round turned up for Pikku alone", () => {
    const looking: Activity = { ...nap, kind: "inspecting", placeId: "cove" };

    expect(describeSeen(looking, 1)).toMatch(/^There is .+\.$/u);
    expect(describeDone(looking)).toBe(
      "Pikku had a good look around the Cove."
    );
  });

  it("names the landmark Pikku is out at, or is walking out to", () => {
    const out: Activity = {
      ...walk,
      landmark: "cairn",
      placeId: "lookout",
      route: ["lookout"],
    };

    const looking: Activity = {
      ...nap,
      kind: "inspecting",
      landmark: "cairn",
      placeId: "lookout",
    };

    expect(describeDoing(out)).toBe("Walking to the cairn");
    expect(describeDone(out)).toBe("Pikku reached the cairn.");
    expect(describeSeen(out, 1)).toBeNull();
    expect(describeDoing(looking)).toBe("Having a good look around the cairn");
    expect(describeSeen(looking, 1)).toMatch(/^There is .+\.$/u);
  });

  it("does not say where a wander ends until Pikku has come across it", () => {
    const finding: Activity = {
      ...walk,
      finding: true,
      landmark: "boat",
      placeId: "cove",
      route: ["cove"],
    };

    expect(describeDoing(finding)).toBe(
      "Wandering off the track from the Cove"
    );
    expect(describeDoing(finding)).not.toContain("boat");
    expect(describeDone(finding)).toBe(
      "Pikku wandered off the track from the Cove and came across the beached boat."
    );
    expect(describeSeen(finding, 1)).toBe(
      "An old blue boat, pulled up on the sand and left there."
    );
  });

  it("keeps what a wander round a place took in for Pikku alone", () => {
    const wandering: Activity = { ...nap, kind: "wandering", placeId: "shed" };

    expect(describeDoing(wandering)).toBe("Having a wander round the Shed");
    expect(describeDone(wandering)).toBe("Pikku had a wander round the Shed.");
    expect(describeSeen(wandering, 1)).toMatch(/^The wander took in .+\.$/u);
  });

  it("has nothing to say about pottering", () => {
    const idle: Activity = { ...nap, endsAt: null, kind: "idle" };

    expect(describeDone(idle)).toBeNull();
  });

  it("says when Pikku is at a loose end, and when Pikku is asleep", () => {
    const idle: Activity = { ...nap, endsAt: null, kind: "idle" };
    const asleep: Activity = { ...nap, kind: "sleeping" };

    expect(describeDoing(idle)).toBe("Pottering about at the Hollow");
    expect(describeDoing(asleep)).toBe("Fast asleep in the Hollow");
    expect(describeDone(asleep)).toBe("Pikku woke up.");
  });
});

describe("describing when Pikku will wake", () => {
  const BEDTIME = 1000 * DAY_MS;

  const asleepFor = (ms: number): Activity => ({
    endsAt: BEDTIME + ms,
    kind: "sleeping",
    placeId: "hollow",
    startedAt: BEDTIME,
  });

  it("says how long is left of a night's sleep", () => {
    const night = asleepFor(8 * HOUR);

    expect(describeWaking(night, BEDTIME)).toBe("Wakes in 8 hours");
    expect(describeWaking(night, BEDTIME + 4.5 * HOUR)).toBe(
      "Wakes in 3.5 hours"
    );
    expect(describeWaking(night, BEDTIME + 8 * HOUR - 12 * MINUTE)).toBe(
      "Wakes in 12 minutes"
    );
  });

  it("gives the wait as the watcher's own where the clock runs fast", () => {
    expect(describeWaking(asleepFor(8 * HOUR), BEDTIME, 24)).toBe(
      "Wakes in 20 minutes"
    );
  });

  it("covers a rest for want of money, which is longer than a night", () => {
    expect(describeWaking(asleepFor(38 * HOUR), BEDTIME)).toBe(
      "Wakes in 38 hours"
    );
  });

  it("says nothing of a Pikku kept in bed with no morning set", () => {
    expect(describeWaking(asleepFor(30 * DAY_MS), BEDTIME)).toBeNull();
  });

  it("says nothing of a Pikku that is up, or due up", () => {
    expect(describeWaking(nap, 0)).toBeNull();
    expect(describeWaking(walk, 0)).toBeNull();
    expect(describeWaking(asleepFor(8 * HOUR), BEDTIME + 8 * HOUR)).toBeNull();
  });
});

describe("describing how Pikku feels", () => {
  it("calls the resting mood cheerful", () => {
    expect(describeMood(RESTING_MOOD)).toBe("Cheerful");
  });

  it("has a word for every mood from best to worst", () => {
    const words = [1, 0.5, 0.2, 0, -0.3, -1].map(describeMood);

    expect(words).toStrictEqual([
      "Delighted",
      "Cheerful",
      "Content",
      "A bit flat",
      "Glum",
      "Miserable",
    ]);
  });

  it("has a word for every energy from most to least", () => {
    const words = [1, 0.4, 0, -0.3, -1].map(describeEnergy);

    expect(words).toStrictEqual([
      "Full of beans",
      "Lively",
      "Steady",
      "Tired",
      "Worn out",
    ]);
  });
});

describe("describing the sky", () => {
  it("puts the weather and the time of day together", () => {
    expect(describeSky("breezy", "afternoon")).toBe("Breezy afternoon");
    expect(describeSky("rain", "night")).toBe("Rainy night");
  });

  it("has a word for each kind of weather", () => {
    const words = (["breezy", "clear", "hot", "rain"] as const).map((weather) =>
      describeWeather(weather)
    );

    expect(words).toStrictEqual(["Breezy", "Clear", "Hot", "Rainy"]);
  });
});
