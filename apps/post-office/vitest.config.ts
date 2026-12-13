import { generateKeyPairSync } from "node:crypto";

import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

/** Where the check of a letter's words is asked for. */
const MODERATION = "https://api.openai.com/v1/moderations";

/**
 * What a test's Worker is told when it asks for anything over the network.
 * Nothing it asks for leaves the machine. The one thing it may ask for is
 * the check of a letter's words, and that is answered here: words that say
 * they are not fit are found not fit, words that say the check is down get
 * no answer worth the name, and anything else passes.
 */
const outbound = async (request: {
  text: () => Promise<string>;
  url: string;
}): Promise<Response> => {
  if (request.url !== MODERATION) {
    return new Response(`The tests may not reach the network: ${request.url}`, {
      status: 403,
    });
  }

  const asked = await request.text();

  if (asked.includes("the check is down")) {
    return new Response("Down", { status: 500 });
  }

  return Response.json({
    results: [{ flagged: asked.includes("not fit to be shown") }],
  });
};

/**
 * A creature made up for the tests, with a key pair of its own. The public
 * half goes in the tests' roster, as `key`, and the tests sign with the
 * private half, which is made afresh on every run and is nobody's secret.
 */
const creature = (name: string, domain: string) => {
  const { privateKey } = generateKeyPairSync("ed25519");
  const jwk = privateKey.export({ format: "jwk" });

  return { domain, jwk, key: jwk.x, name };
};

const CREATURES = [
  creature("Pikku", "pikku.example"),
  creature("Other", "other.example"),
  creature("Third", "third.example"),
];

// The post office the tests run is the real one, with a roster of the
// creatures above in place of the one in the repository: `test/worker.ts`.
// It takes itself to have a key for the check, which is not one, and a
// secret for the postmaster that the tests made up.
export default defineConfig({
  plugins: [
    cloudflareTest({
      main: "./test/worker.ts",
      miniflare: {
        bindings: {
          ADMIN_SECRET: "a-secret-only-the-tests-know",
          AUDIENCE: "mail.example",
          OPENAI_API_KEY: "not-a-key-the-tests-made-it-up",
          TEST_CREATURES: JSON.stringify(CREATURES),
        },
        outboundService: outbound,
      },
      wrangler: { configPath: "./wrangler.jsonc" },
    }),
  ],
  test: {
    coverage: {
      // The deployed entry is three lines that join the roster in the
      // repository to the Worker. The tests run the Worker with a roster of
      // their own, and check the repository's roster by itself.
      exclude: ["src/index.ts"],
      include: ["src/**/*.ts"],
      provider: "istanbul",
      reporter: ["text"],
      // Every line and every function of each file, or the run fails. A
      // file that no test loads is counted as not run at all.
      thresholds: { functions: 100, lines: 100, perFile: true },
    },
    include: ["test/*.test.ts"],
  },
});
