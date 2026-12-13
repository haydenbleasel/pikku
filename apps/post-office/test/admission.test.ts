import type { Json } from "@pikku/mail/json";
import { WELL_KNOWN } from "@pikku/mail/roster";
import { describe, expect, it } from "vitest";

import type { Ask } from "../src/admission.ts";
import { checkRoster, provenBy, toProve } from "../src/admission.ts";

/** Keys of the right length, which is all the roster asks of one. */
const KEY_A = "A".repeat(43);
const KEY_B = "B".repeat(43);
const KEY_C = "C".repeat(43);

const PIKKU = { domain: "pikku.example", key: KEY_A, name: "Pikku" };
const OTHER = { domain: "other.example", key: KEY_B, name: "Other" };

/** Domains that each serve a file, and a note of what was asked of them. */
const serving = (files: Record<string, Response | Error>) => {
  const asked: { address: string; init: RequestInit }[] = [];

  const ask: Ask = (address, init) => {
    asked.push({ address, init });

    const file = files[address] ?? new Response("Not found", { status: 404 });

    return file instanceof Error
      ? Promise.reject(file)
      : Promise.resolve(file.clone());
  };

  return { ask, asked };
};

const fileAt = (domain: string): string => `https://${domain}${WELL_KNOWN}`;

const holding = (file: Json): Response => Response.json(file);

describe("the entries that have to be shown", () => {
  it("are the new ones, and the ones with a new key", () => {
    const moved = { ...OTHER, key: KEY_C };
    const renamed = { ...PIKKU, name: "Pikku the Second" };

    expect(toProve([PIKKU, OTHER], [])).toStrictEqual([PIKKU, OTHER]);
    expect(toProve([PIKKU, OTHER], [PIKKU])).toStrictEqual([OTHER]);
    expect(toProve([PIKKU, moved], [PIKKU, OTHER])).toStrictEqual([moved]);
    expect(toProve([renamed, OTHER], [PIKKU, OTHER])).toStrictEqual([]);
    expect(toProve([PIKKU], [PIKKU, OTHER])).toStrictEqual([]);
  });
});

describe("a creature's domain", () => {
  it("shows the creature by serving the key in its entry", async () => {
    const { ask, asked } = serving({
      [fileAt("pikku.example")]: holding({ key: KEY_A }),
    });

    const fault = await provenBy(PIKKU, ask);
    const [{ address, init } = { address: "", init: {} }] = asked;

    expect(fault).toBeNull();
    expect(address).toBe("https://pikku.example/.well-known/post-office.json");
    // A domain that sends the asker elsewhere has not answered for itself.
    expect(init.redirect).toBe("error");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("does not show it by serving another key, or none", async () => {
    const address = fileAt("pikku.example");

    const faults = await Promise.all(
      [
        holding({ key: KEY_B }),
        holding({ key: 1 }),
        holding([KEY_A]),
        new Response("not json"),
        holding({ key: KEY_A, padding: "a".repeat(5000) }),
        new Response("Gone", { status: 410 }),
        new Error("The domain does not answer."),
      ].map(
        async (file) => await provenBy(PIKKU, serving({ [address]: file }).ask)
      )
    );

    expect(faults).toStrictEqual([
      "pikku.example serves another key than the one in its entry",
      `${address} is not a file with a key in it`,
      `${address} is not a file with a key in it`,
      `${address} is not a file with a key in it`,
      `${address} is not a file with a key in it`,
      `${address} answered 410`,
      `${address} could not be read`,
    ]);
  });
});

describe("a proposed roster", () => {
  it("passes when every new entry is shown by its domain", async () => {
    const { ask, asked } = serving({
      [fileAt("other.example")]: holding({ key: KEY_B }),
    });

    const checked = await checkRoster([PIKKU, OTHER], [PIKKU], ask);

    expect(checked).toStrictEqual({
      lines: ["Other (other.example): its domain serves the same key."],
      ok: true,
    });
    // The entry that was there already is not asked to show itself again.
    expect(asked).toHaveLength(1);
  });

  it("fails when any new entry is not, and says which", async () => {
    const { ask } = serving({
      [fileAt("pikku.example")]: holding({ key: KEY_A }),
      [fileAt("other.example")]: holding({ key: KEY_C }),
    });

    const checked = await checkRoster([PIKKU, OTHER], [], ask);

    expect(checked).toStrictEqual({
      lines: [
        "Pikku (pikku.example): its domain serves the same key.",
        "Other (other.example): other.example serves another key than the one in its entry.",
      ],
      ok: false,
    });
  });

  it("fails when it does not hold up, before any domain is asked", async () => {
    const { ask, asked } = serving({});
    const sharing = [PIKKU, { ...OTHER, key: KEY_A }];
    const checked = await checkRoster(sharing, [], ask);

    expect(checked).toStrictEqual({
      lines: ["Entry 2 has the key of another entry."],
      ok: false,
    });
    expect(asked).toStrictEqual([]);
  });

  it("passes with nothing to show when no entry is new", async () => {
    const { ask, asked } = serving({});
    const checked = await checkRoster([PIKKU], [PIKKU, OTHER], ask);

    expect(checked).toStrictEqual({
      lines: ["No entry is new or has a new key."],
      ok: true,
    });
    expect(asked).toStrictEqual([]);
  });

  it("asks every entry to show itself when the roster there is does not hold up", async () => {
    const { ask, asked } = serving({
      [fileAt("pikku.example")]: holding({ key: KEY_A }),
    });

    const checked = await checkRoster([PIKKU], "not a roster", ask);

    expect(checked.ok).toBeTruthy();
    expect(asked).toHaveLength(1);
  });
});
