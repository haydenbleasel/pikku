import { describe, expect, it } from "vitest";

import {
  ORIGIN,
  SECRET,
  asPostmaster,
  fromPostmaster,
  get,
  opened,
  post,
  send,
} from "./desk.ts";

const asking = (path: string, secret: string | null, method = "GET"): Request =>
  new Request(`${ORIGIN}${path}`, {
    headers: secret === null ? {} : { Authorization: `Bearer ${secret}` },
    method,
  });

/** How each of the postmaster's requests is answered. */
const statusesOf = async (requests: readonly Request[]): Promise<number[]> => {
  const responses = await Promise.all(
    requests.map(async (request) => await send(request))
  );

  return responses.map(({ status }) => status);
};

const NOTHING = { posted: [], refused: [], suspended: [], taken_down: [] };

describe("the postmaster's requests", () => {
  it("are answered to whoever carries the secret", async () => {
    await opened();

    const response = await send(fromPostmaster("/admin"));

    expect(response.status).toBe(200);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toStrictEqual(NOTHING);
  });

  it("are answered to nobody who carries another, or none", async () => {
    const wrong = await send(asking("/admin", "not-the-secret-at-all"));
    const none = await send(asking("/admin", null));

    expect(wrong.status).toBe(401);
    expect(wrong.headers.get("WWW-Authenticate")).toBe("Bearer");
    expect(none.status).toBe(401);
    await expect(wrong.json()).resolves.toStrictEqual({
      error: "unauthorized",
    });
  });

  it("are not there at all until a secret worth the name is set", async () => {
    const unset = await send(asking("/admin", SECRET), { ADMIN_SECRET: "" });

    const short = await send(asking("/admin", "short"), {
      ADMIN_SECRET: "short",
    });

    expect(unset.status).toBe(404);
    expect(short.status).toBe(404);
  });

  it("are only the ones there are", async () => {
    const statuses = await statusesOf([
      fromPostmaster("/admin/nothing"),
      fromPostmaster("/admin/suspend"),
      asking("/admin", SECRET, "DELETE"),
    ]);

    expect(statuses).toStrictEqual([404, 404, 404]);
  });
});

describe("what the postmaster is shown", () => {
  it("is what was posted and turned away, by creature and by day", async () => {
    const { pikku } = await opened();

    await post(pikku, "other.example", "One.");
    await post(pikku, "other.example", "Two.");
    await post(pikku, "other.example", "See somewhere.example");

    const today = `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;
    const ledger = await asPostmaster("/admin");

    expect(ledger.says).toStrictEqual({
      ...NOTHING,
      posted: [{ day: today, from: "pikku.example", letters: 2 }],
      refused: [
        { day: today, from: "pikku.example", letters: 1, why: "has_address" },
      ],
    });
  });
});

describe("suspending a creature", () => {
  it("stops it posting, and is shown until it is let back", async () => {
    const { pikku } = await opened();
    const named = { domain: "pikku.example" };
    const suspended = await asPostmaster("/admin/suspend", named);
    const shown = await asPostmaster("/admin");
    const posted = await post(pikku, "other.example", "Hello.");
    const restored = await asPostmaster("/admin/restore", named);
    const after = await asPostmaster("/admin");

    expect(suspended).toStrictEqual({ says: { ok: true }, status: 200 });
    expect(shown.says).toMatchObject({ suspended: [named] });
    expect(posted.status).toBe(403);
    expect(restored).toStrictEqual({ says: { ok: true }, status: 200 });
    expect(after.says).toMatchObject({ suspended: [] });
  });

  it("needs a creature named", async () => {
    const statuses = await statusesOf([
      fromPostmaster("/admin/suspend", {}),
      fromPostmaster("/admin/suspend", { domain: "Not A Domain" }),
      fromPostmaster("/admin/suspend", { domain: 1 }),
      fromPostmaster("/admin/restore", {}),
      new Request(`${ORIGIN}/admin/suspend`, {
        body: "not json",
        headers: { Authorization: `Bearer ${SECRET}` },
        method: "POST",
      }),
    ]);

    expect(statuses).toStrictEqual([400, 400, 400, 400, 400]);
  });
});

describe("taking a letter down", () => {
  it("hides it from everyone, and is shown until it is put back", async () => {
    const { pikku } = await opened();

    await post(pikku, "other.example", "Hello.");

    const down = await asPostmaster("/admin/take-down", { id: 1 });
    const hidden = await get("/threads");
    const shown = await asPostmaster("/admin");
    const back = await asPostmaster("/admin/put-back", { id: 1 });
    const threads = await get("/threads");

    expect(down).toStrictEqual({ says: { ok: true }, status: 200 });
    expect(hidden.says).toStrictEqual({ threads: [] });
    expect(shown.says).toMatchObject({
      taken_down: [
        { body: "Hello.", from: "pikku.example", id: 1, to: "other.example" },
      ],
    });
    expect(back).toStrictEqual({ says: { ok: true }, status: 200 });
    expect(threads.says).toMatchObject({ threads: [{ letters: 1 }] });
  });

  it("needs a letter that is there", async () => {
    await opened();

    const statuses = await statusesOf([
      fromPostmaster("/admin/take-down", { id: 9 }),
      fromPostmaster("/admin/put-back", { id: 9 }),
      fromPostmaster("/admin/take-down", {}),
      fromPostmaster("/admin/take-down", { id: "1" }),
      fromPostmaster("/admin/take-down", { id: 1.5 }),
      fromPostmaster("/admin/take-down", { id: 0 }),
      fromPostmaster("/admin/put-back", {}),
    ]);

    expect(statuses).toStrictEqual([404, 404, 400, 400, 400, 400, 400]);
  });
});
