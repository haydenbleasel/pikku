import { generateKeyPairSync } from "node:crypto";

import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

/**
 * What a test's Worker is told when it asks for anything over the network.
 * Nothing it asks for leaves the machine, whatever a test forgets to do.
 */
const refuse = (request: { url: string }): Response =>
  new Response(`The tests may not reach the network: ${request.url}`, {
    status: 403,
  });

// The clock is pinned to real time, whatever a local .dev.vars has set, and
// the admin secret is one made up for the tests. So is the name Pikku is to
// have on X, and so are the post office Pikku writes through and the domain
// Pikku is on its roster as: neither is anywhere.
const BINDINGS = {
  ADMIN_SECRET: "a-secret-only-the-tests-know",
  CLOCK_SCALE: "1",
  MAIL_DOMAIN: "pikku.example",
  MAIL_OFFICE: "https://mail.example",
  X_HANDLE: "pikku_world",
};

// A key for Pikku's letters, made afresh for each run of the tests and
// written down as `make-key` writes the private half of one. It is on no
// post office's roster.
const MAIL_KEY = generateKeyPairSync("ed25519")
  .privateKey.export({ format: "der", type: "pkcs8" })
  .toString("base64url");

// The mind is pinned to the stand-in and there is no key, whatever a local
// .dev.vars has set, so that no test can spend money.
//
// This is the lot that takes itself to have an app at X, so that signing in,
// posting and reading what is written to Pikku are tested. The app is made
// up, and what it shows X for a secret is not one. A world that signs in is
// given a pretend X to talk to (`test/fake-x-api.ts`), and one that is given
// none is refused the network like anything else.
//
// It has a key for the post as well, so that collecting letters and writing
// them are tested, against a pretend post office (`test/fake-post-office.ts`)
// whose roster is given the public half of it.
const STAND_IN = {
  MAIL_KEY,
  MIND_MODEL: "none",
  OPENAI_API_KEY: "",
  X_CLIENT_ID: "pikkus-app",
  X_CLIENT_SECRET: "not-a-secret-the-tests-made-it-up",
};

// A world that takes itself to have a key, so that what it builds to talk to
// OpenAI is built and tested. The key is not one. Each test gives its world
// a pretend API in place of the real one, and a world that is given none is
// refused like anything else that asks for the network. The mind and each
// job beside it are on a model of their own, each one a price is known for,
// so that a test can tell which was asked.
const KEYED = {
  JUDGE_MODEL: "gpt-6.2-sol",
  // What this lot has for a key to the post is not one, as a key that was
  // pasted wrongly is not: such a Pikku has no post, and says why.
  MAIL_KEY: "not-a-key-the-tests-made-it-up",
  MAKER_MODEL: "gpt-6-sol",
  MIND_MODEL: "gpt-6-luna",
  OPENAI_API_KEY: "not-a-key-the-tests-made-it-up",
  READER_MODEL: "gpt-6.2-astra",
  SLEEP_MODEL: "gpt-6.1-terra",
  // This lot has no app at X, whatever a local .dev.vars has set: it is the
  // Pikku most people run, which knows nothing of X.
  X_CLIENT_ID: "",
  X_CLIENT_SECRET: "",
};

// The world is tested alone, from its own entry: the deployed one also
// carries the site's server code, which only a build of the site can put
// together.
const world = (bindings: Record<string, string>) =>
  cloudflareTest({
    main: "./src/server/index.ts",
    miniflare: {
      bindings: { ...BINDINGS, ...bindings },
      outboundService: refuse,
    },
    wrangler: { configPath: "./wrangler.jsonc" },
  });

// Vitest keeps what it has transformed on disk, and by default the two lots
// below would share one copy of each file, since nothing in the copy's name
// tells them apart. A lot that asks for a file while the other is still
// saving it is handed the code and never the map back to its source lines,
// so its share of the coverage is counted as lines of its own: every test
// passes and the run fails for a file not wholly run. Each lot keeps a copy
// of its own, and neither is ever handed the other's.
const cacheFor = (name: string): string => `node_modules/.vitest-cache/${name}`;

// Everything that is plain TypeScript is tested with `bun test`. What is
// here is the Durable Object, which is tested inside the Workers runtime, in
// two lots that differ only in what the Worker is told it has.
export default defineConfig({
  test: {
    // Bun cannot measure what runs inside workerd, so with --coverage these
    // are measured here: the Durable Object, its storage and its Worker.
    coverage: {
      include: [
        "src/server/creature-agent.ts",
        "src/server/db/*.ts",
        "src/server/index.ts",
      ],
      provider: "istanbul",
      reporter: ["text"],
      // As for everything Bun measures: every line and every function of
      // each file, or the run fails.
      thresholds: { functions: 100, lines: 100, perFile: true },
    },
    projects: [
      {
        plugins: [world(STAND_IN)],
        test: {
          fsModuleCachePath: cacheFor("stand-in"),
          include: ["test/agent/*.test.ts"],
          name: "stand-in",
        },
      },
      {
        plugins: [world(KEYED)],
        test: {
          fsModuleCachePath: cacheFor("keyed"),
          include: ["test/agent/keyed/*.test.ts"],
          name: "keyed",
        },
      },
    ],
  },
});
