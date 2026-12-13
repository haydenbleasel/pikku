import { describe, expect, it } from "bun:test";

import { guarded } from "../../src/server/headers.ts";

describe("what goes with everything the world answers", () => {
  it("tells a browser to take an answer for what it is, and to frame and run nothing", () => {
    const answer = guarded(Response.json({ day: 1 }));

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
        { day: 1 },
        { headers: { "Cache-Control": "public, max-age=5" }, status: 404 }
      )
    );

    expect(answer.status).toBe(404);
    expect(answer.headers.get("Cache-Control")).toBe("public, max-age=5");
    expect(answer.headers.get("Content-Type")).toContain("application/json");
    await expect(answer.json()).resolves.toStrictEqual({ day: 1 });
  });

  it("keeps what an answer says of itself, where it says more", () => {
    const picture = new Response("a picture", {
      headers: { "Content-Security-Policy": "default-src 'none'; sandbox" },
    });

    expect(guarded(picture).headers.get("Content-Security-Policy")).toBe(
      "default-src 'none'; sandbox"
    );
  });

  it("leaves the answer that opens a connection as it is", () => {
    const opening = new Response(null, { status: 101 });

    expect(guarded(opening)).toBe(opening);
  });
});
