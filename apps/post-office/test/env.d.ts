// What the tests' Worker is told that the deployed one is not: the creatures
// made up for a run, with their keys. See vitest.config.ts.
declare namespace Cloudflare {
  interface Env {
    TEST_CREATURES: string;
  }
}
