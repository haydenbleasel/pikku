import { readFile } from "node:fs/promises";
import path from "node:path";

import { readJson } from "@pikku/mail/json";

import { checkRoster } from "../src/admission.ts";

/**
 * Checks a roster that a pull request proposes, from a terminal or from the
 * workflow that runs on such a pull request:
 *
 *   bun scripts/check-roster.ts <proposed roster.json>
 *
 * The proposed roster is read as data and nothing in it is run. Each entry
 * that is new, or has a new key, is asked to show its key at its own
 * domain. It ends with an error if the roster does not hold up or an entry
 * is not shown.
 */

const proposedPath = process.argv.at(2);

if (proposedPath === undefined) {
  throw new Error("Name the file that holds the proposed roster.");
}

const currentPath = path.join(import.meta.dirname, "..", "roster.json");

const [proposed, current] = await Promise.all([
  readFile(proposedPath, "utf-8"),
  readFile(currentPath, "utf-8"),
]);

const checked = await checkRoster(
  readJson(proposed),
  readJson(current),
  async (address, asked) => await fetch(address, asked)
);

for (const line of checked.lines) {
  process.stdout.write(`${line}\n`);
}

process.exitCode = checked.ok ? 0 : 1;
