import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

/**
 * The site's settings, as they are written. They are read and not loaded:
 * loading them would bring in the code that starts the world in development.
 */
const settings = readFileSync("blume.config.ts", "utf-8");

/** Each reference the site builds from a description of an API. */
const references = settings.match(/openapi\(\{[^}]*\}\)/gu) ?? [];

describe("the API's reference", () => {
  it("only describes the API: no page of it can send a request", () => {
    const silent = references.filter((reference) =>
      reference.includes("playground: false")
    );

    expect(references).toHaveLength(1);
    expect(silent).toStrictEqual(references);
  });

  it("has no proxy that would send a page's requests on", () => {
    expect(settings).not.toContain("proxy");
  });
});

/** What tells Wrangler to read `.dev.vars` and nothing in its place. */
const ONLY_DEV_VARS = "CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV";

describe("the world on one machine", () => {
  it("takes no settings from the shell it is started from, in development", () => {
    expect(settings).toContain(`${ONLY_DEV_VARS}: "false"`);
  });

  it("takes none from it in a preview either", () => {
    const scripts = readFileSync("package.json", "utf-8");

    expect(scripts).toContain(`${ONLY_DEV_VARS}=false wrangler dev`);
  });
});
