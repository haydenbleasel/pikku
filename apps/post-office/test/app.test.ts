import { readRoster } from "@pikku/mail/roster";
import { describe, expect, it } from "vitest";

import roster from "../roster.json";
import { rosterFrom } from "../src/app.ts";
import type { Counter } from "../src/limits.ts";
import { ORIGIN, SECRET, opened, posting, send } from "./desk.ts";

/** A count that is already full, and says what it was asked to count. */
const full = () => {
  const asked: string[] = [];

  const counter: Counter = {
    limit: ({ key }) => {
      asked.push(key);

      return Promise.resolve({ success: false });
    },
  };

  return { asked, counter };
};

const from = (path: string, init: RequestInit = {}): Request =>
  new Request(`${ORIGIN}${path}`, {
    ...init,
    headers: { ...init.headers, "CF-Connecting-IP": "203.0.113.7" },
  });

describe("the roster in the repository", () => {
  it("holds up", () => {
    expect(readRoster(roster)).toMatchObject({ ok: true });
  });
});

describe("a roster that does not hold up", () => {
  it("stops the post office from starting", () => {
    expect(() => rosterFrom([{ name: "Nobody" }])).toThrow(
      "The roster does not hold up. Entry 1 needs a domain, in lower case."
    );
    expect(rosterFrom([])).toStrictEqual([]);
  });
});

describe("how often one address may ask", () => {
  it("is counted for reading, and what is over the count is turned away", async () => {
    const { asked, counter } = full();
    const response = await send(from("/threads"), { ASKING: counter });

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(asked).toStrictEqual(["203.0.113.7"]);
  });

  it("is counted apart for posting and for the postmaster's requests", async () => {
    const { pikku } = await opened();
    const { asked, counter } = full();
    const hello = { body: "Hello.", to: "other.example" };
    const signed = await posting(pikku, hello);

    signed.headers.set("CF-Connecting-IP", "203.0.113.7");

    const posted = await send(signed, { CHANGING: counter });
    const secret = { headers: { Authorization: `Bearer ${SECRET}` } };
    const admin = await send(from("/admin", secret), { CHANGING: counter });

    expect(posted.status).toBe(429);
    expect(admin.status).toBe(429);
    expect(asked).toHaveLength(2);
  });

  it("counts a try at the postmaster's page with the posting", async () => {
    const { asked, counter } = full();
    const response = await send(from("/dashboard"), { CHANGING: counter });

    expect(response.status).toBe(429);
    expect(asked).toHaveLength(1);
  });

  it("counts a stray request with the reading, whatever its method", async () => {
    const { asked, counter } = full();
    const stray = from("/threads", { method: "POST" });
    const response = await send(stray, { ASKING: counter });

    expect(response.status).toBe(429);
    expect(asked).toHaveLength(1);
  });
});

describe("a request that is neither a reading nor a posting", () => {
  it("finds nothing there", async () => {
    const response = await send(
      new Request(`${ORIGIN}/threads`, { method: "DELETE" })
    );

    expect(response.status).toBe(404);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
  });
});
