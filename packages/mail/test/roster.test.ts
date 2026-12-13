import { beforeAll, describe, expect, it } from "bun:test";

import { NAME_MAX_LENGTH, readRoster } from "../src/roster.ts";
import { makeCreature } from "./keys.ts";

/**
 * An entry as a test writes one. It is a type and not an interface so that
 * it can be handed over as JSON, which the roster is read from.
 */
// oxlint-disable-next-line typescript/consistent-type-definitions -- see above
type Entry = { domain: string; key: string; name: string };

let pikku: Entry;
let other: Entry;

beforeAll(async () => {
  const [one, two] = await Promise.all([makeCreature(), makeCreature()]);

  pikku = { domain: "pikku.example", key: one.written, name: "Pikku" };
  other = { domain: "other.example", key: two.written, name: "Other" };
});

describe("the roster", () => {
  it("is read as its creatures, in the order they are written", () => {
    expect(readRoster([pikku, other])).toEqual({
      ok: true,
      roster: [pikku, other],
    });
    expect(readRoster([])).toEqual({ ok: true, roster: [] });
  });

  it("keeps only what an entry is for", () => {
    expect(readRoster([{ ...pikku, more: "of anything" }])).toEqual({
      ok: true,
      roster: [pikku],
    });
  });

  it("has to be a list", () => {
    expect(readRoster({ creatures: [] })).toEqual({
      ok: false,
      why: "The roster is not a list.",
    });
    expect(readRoster(undefined)).toMatchObject({ ok: false });
  });

  it("says which entry is wrong, and how", () => {
    expect(readRoster([pikku, "other.example"])).toEqual({
      ok: false,
      why: "Entry 2 is not an object.",
    });

    for (const name of [1, "", " Pikku", "Pik\nku", "a".repeat(41)]) {
      expect(readRoster([{ ...pikku, name }])).toEqual({
        ok: false,
        why: `Entry 1 needs a name of one line, at most ${NAME_MAX_LENGTH} characters.`,
      });
    }

    for (const domain of [1, "Pikku.example", "pikku"]) {
      expect(readRoster([{ ...pikku, domain }])).toEqual({
        ok: false,
        why: "Entry 1 needs a domain, in lower case.",
      });
    }

    for (const key of [1, "", "too-short", "not base64!"]) {
      expect(readRoster([{ ...pikku, key }])).toEqual({
        ok: false,
        why: "Entry 1 needs a key: the 32 bytes of an Ed25519 public key, in base64url.",
      });
    }
  });

  it("lets no two creatures share a domain, a key or a name", () => {
    expect(readRoster([pikku, { ...other, domain: pikku.domain }])).toEqual({
      ok: false,
      why: "Entry 2 has the domain of another entry.",
    });
    expect(readRoster([pikku, { ...other, key: pikku.key }])).toEqual({
      ok: false,
      why: "Entry 2 has the key of another entry.",
    });
    expect(readRoster([pikku, { ...other, name: "PIKKU" }])).toEqual({
      ok: false,
      why: "Entry 2 has the name of another entry.",
    });
  });
});
