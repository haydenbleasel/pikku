import { describe, expect, it } from "bun:test";

import {
  TOOLS,
  instructionsFor,
  parseThought,
} from "../../scripts/spike/brief.ts";
import { ACTION_NAMES, INSTRUCTIONS } from "../../src/server/mind/brief.ts";
import { PLACE_IDS } from "../../src/world/map.ts";

describe("what the model is told for each kind of turn", () => {
  it("names every place for the tool kind too", () => {
    const instructions = instructionsFor("tool");

    for (const place of PLACE_IDS) {
      expect(instructions).toContain(`- ${place}: `);
    }
  });

  it("explains the actions in words only when there are no tools", () => {
    expect(instructionsFor("structured")).toBe(INSTRUCTIONS);
    expect(instructionsFor("tool")).not.toContain("- use_place: ");
  });

  it("offers a tool for each thing the world can do", () => {
    // The five there were when the two kinds of turn were measured.
    expect(TOOLS.map((tool) => tool.name)).toStrictEqual([
      "go_to",
      "use_place",
      "inspect",
      "say",
      "wait",
    ]);
    expect(ACTION_NAMES).toStrictEqual(
      expect.arrayContaining(["go_to", "wait"])
    );
  });

  it("reads a closing thought", () => {
    expect(parseThought('{"thought":"Lovely leaves."}')).toBe("Lovely leaves.");
    expect(parseThought("Lovely leaves.")).toBeNull();
  });
});
