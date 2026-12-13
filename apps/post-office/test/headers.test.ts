import { describe, expect, it } from "vitest";

import { guarded, open } from "../src/headers.ts";

describe("what goes with everything the post office answers", () => {
  it("tells a browser to take an answer for what it is, and to frame and run nothing", () => {
    const answer = guarded(Response.json({ letters: [] }));

    expect(answer.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(answer.headers.get("X-Frame-Options")).toBe("DENY");
    expect(answer.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(answer.headers.get("Content-Security-Policy")).toBe(
      "default-src 'none'; frame-ancestors 'none'"
    );
  });

  it("keeps the answer as it was in every other way", async () => {
    const answer = guarded(
      Response.json(
        { error: "not_found" },
        { headers: { "Cache-Control": "no-store" }, status: 404 }
      )
    );

    expect(answer.status).toBe(404);
    expect(answer.headers.get("Cache-Control")).toBe("no-store");
    expect(answer.headers.get("Content-Type")).toContain("application/json");
    await expect(answer.json()).resolves.toStrictEqual({ error: "not_found" });
  });
});

describe("an answer anyone may read", () => {
  it("may be read from any site's page", async () => {
    const answer = open(Response.json({ letters: [] }, { status: 200 }));

    expect(answer.headers.get("Access-Control-Allow-Origin")).toBe("*");
    await expect(answer.json()).resolves.toStrictEqual({ letters: [] });
  });
});
