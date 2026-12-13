import { describe, expect, it } from "bun:test";

import { finishSignIn } from "../../src/server/x-routes.ts";
import type { XWorld } from "../../src/server/x-routes.ts";
import { X_CALLBACK, X_OUTCOMES } from "../../src/world/admin.ts";
import type { XOutcome } from "../../src/world/admin.ts";

const ORIGIN = "http://pikku.test";

/** A pretend world that keeps what it was sent back with. */
const pretend = (outcome: XOutcome = "connected") => {
  const asked: [state: string, code: string][] = [];

  const world: XWorld = {
    finishX: (state, code) => {
      asked.push([state, code]);

      return Promise.resolve(outcome);
    },
  };

  return { asked, world };
};

const back = (query: string): URL => new URL(`${ORIGIN}${X_CALLBACK}${query}`);

describe("coming back from a sign-in at X", () => {
  it("is to the address the app at X is given", () => {
    expect(X_CALLBACK).toBe("/api/x/callback");
  });

  it("hands the world the ticket and the code, and goes on to the admin page", async () => {
    const { asked, world } = pretend();

    const answer = await finishSignIn(
      back("?state=a-ticket&code=a-code"),
      world
    );

    expect(asked).toStrictEqual([["a-ticket", "a-code"]]);
    expect(answer.status).toBe(303);
    expect(answer.headers.get("Location")).toBe("/admin?x=connected");
    expect(answer.headers.get("Cache-Control")).toBe("no-store");
    await expect(answer.text()).resolves.toBe("");
  });

  it("says how it went in the address, whichever way it went", async () => {
    const went = await Promise.all(
      X_OUTCOMES.map(async (outcome) => {
        const answer = await finishSignIn(
          back("?state=a-ticket&code=a-code"),
          pretend(outcome).world
        );

        return answer.headers.get("Location");
      })
    );

    expect(went).toStrictEqual([
      "/admin?x=connected",
      "/admin?x=refused",
      "/admin?x=expired",
      "/admin?x=wrong",
      "/admin?x=failed",
    ]);
  });

  it("hands on an empty code when the person said no, for the world to make of it", async () => {
    const { asked, world } = pretend("refused");

    const answer = await finishSignIn(
      back("?state=a-ticket&error=access_denied"),
      world
    );

    expect(asked).toStrictEqual([["a-ticket", ""]]);
    expect(answer.headers.get("Location")).toBe("/admin?x=refused");
  });

  it("asks the world nothing with no ticket, or with more than X would send", async () => {
    const { asked, world } = pretend();
    const long = "x".repeat(1025);

    const answers = await Promise.all([
      finishSignIn(back(""), world),
      finishSignIn(back("?code=a-code"), world),
      finishSignIn(back(`?state=${long}&code=a-code`), world),
      finishSignIn(back(`?state=a-ticket&code=${long}`), world),
    ]);

    expect(asked).toStrictEqual([]);
    expect(
      answers.map((answer) => answer.headers.get("Location"))
    ).toStrictEqual(Array.from({ length: 4 }, () => "/admin?x=expired"));
  });
});
