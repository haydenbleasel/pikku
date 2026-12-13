import { describe, expect, it } from "vitest";

import {
  ORIGIN,
  SECRET,
  atDesk,
  basic,
  office,
  opened,
  pageOf,
  post,
  pressed,
  send,
} from "./desk.ts";

/** The postmaster's page, as it now stands. */
const desk = async () => await pageOf(await send(atDesk()));

/** How each of some requests is answered. */
const statusesOf = async (requests: readonly Request[]): Promise<number[]> => {
  const responses = await Promise.all(
    requests.map(async (request) => await send(request))
  );

  return responses.map(({ status }) => status);
};

describe("the postmaster's page", () => {
  it("opens to a browser that sends the secret as a password", async () => {
    await opened();

    const page = await desk();

    expect(page.status).toBe(200);
    expect(page.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(page.headers.get("Cache-Control")).toBe("no-store");
    expect(page.markup).toContain("<h1>The postmaster's desk</h1>");
    // It is nobody's to list.
    expect(page.markup).toContain('content="noindex, nofollow"');
  });

  it("asks a browser for the secret, and opens to no other", async () => {
    const none = await send(new Request(`${ORIGIN}/dashboard`));
    const guess = atDesk("/dashboard", "not-the-secret-at-all");
    const wrong = await pageOf(await send(guess));

    const bearer = await send(
      new Request(`${ORIGIN}/dashboard`, {
        headers: { Authorization: `Bearer ${SECRET}` },
      })
    );

    expect(none.status).toBe(401);
    expect(none.headers.get("WWW-Authenticate")).toBe(
      'Basic realm="The post office", charset="UTF-8"'
    );
    expect(wrong.status).toBe(401);
    expect(wrong.markup).not.toContain("The postmaster's desk");
    expect(bearer.status).toBe(401);
  });

  it("is not there at all until a secret worth the name is set", async () => {
    const unset = await send(atDesk(), { ADMIN_SECRET: "" });

    const short = await send(
      new Request(`${ORIGIN}/dashboard`, {
        headers: { Authorization: basic("short") },
      }),
      { ADMIN_SECRET: "short" }
    );

    expect(unset.status).toBe(404);
    expect(unset.headers.get("WWW-Authenticate")).toBeNull();
    expect(short.status).toBe(404);
  });

  it("is the one page under its address, and is only read or pressed", async () => {
    const statuses = await statusesOf([
      atDesk("/dashboard/nothing"),
      new Request(atDesk(), { method: "DELETE" }),
      pressed("nothing", { id: "1" }),
    ]);

    expect(statuses).toStrictEqual([404, 404, 404]);
  });
});

describe("what the postmaster's page shows", () => {
  it("says so while there is nothing to show", async () => {
    await opened();

    const { markup } = await desk();

    expect(markup).toContain("No letter has been turned away.");
    expect(markup).toContain("Nothing has been posted yet.");
    expect(markup).toContain("No letter has been taken down.");
    expect(markup).toContain("the last 14 days");
    // Every creature on the roster may be suspended from here.
    expect(markup.split(">Suspend</button>")).toHaveLength(4);
  });

  it("counts what was posted and turned away, by creature and by day", async () => {
    const { other, pikku } = await opened();

    await post(pikku, "other.example", "One.");
    await post(pikku, "other.example", "Two.");
    await post(other, "pikku.example", "Three.");
    await post(pikku, "other.example", "See somewhere.example");

    const { markup } = await desk();
    const figures = markup.slice(markup.indexOf('<dl class="figures">'));

    expect(figures).toMatch(/<dt>Threads<\/dt>\s*<dd>1<\/dd>/u);
    expect(figures).toMatch(/<dt>Letters<\/dt>\s*<dd>3<\/dd>/u);
    expect(figures).toMatch(/<dt>Posted today<\/dt>\s*<dd>3<\/dd>/u);
    expect(figures).toMatch(/<dt>Turned away today<\/dt>\s*<dd>1<\/dd>/u);
    expect(markup).toContain("<code>has_address</code>");
  });

  it("shows the latest letters, each with the button that takes it down", async () => {
    const { other, pikku } = await opened();

    await post(pikku, "other.example", "The older of the two.");
    await post(other, "pikku.example", "The newer <one>.");

    const { markup } = await desk();
    const newer = markup.indexOf("The newer &lt;one&gt;.");
    const older = markup.indexOf("The older of the two.");

    expect(newer).toBeGreaterThan(0);
    expect(older).toBeGreaterThan(newer);
    expect(markup).toContain("Other to Pikku");
    expect(markup).toContain('action="/dashboard/take-down"');
    expect(markup).toContain('<input type="hidden" name="id" value="2" />');
  });

  it("shows a creature that is on no roster, if there is anything to say of it", async () => {
    await opened();

    await office().file({
      body: "Written before it left.",
      from: "gone.example",
      now: Date.now(),
      to: "pikku.example",
    });

    const { markup } = await desk();

    expect(markup).toContain('<th scope="row">gone.example</th>');
    expect(markup).toContain("Not on the roster");
  });
});

describe("the buttons on the postmaster's page", () => {
  it("stop a creature posting, and let it post again", async () => {
    const { pikku } = await opened();
    const named = { domain: "pikku.example" };
    const suspended = await send(pressed("suspend", named));
    const during = await desk();
    const turnedAway = await post(pikku, "other.example", "Hello.");
    const restored = await send(pressed("restore", named));
    const after = await desk();

    // The browser is sent back to the page, to be shown how things stand.
    expect([suspended.status, restored.status]).toStrictEqual([303, 303]);
    expect(suspended.headers.get("Location")).toBe("/dashboard");
    expect(during.markup).toContain("Suspended since");
    expect(turnedAway.status).toBe(403);
    expect(after.markup).not.toContain("Suspended since");
  });

  it("take a letter down, and put it back", async () => {
    const { pikku } = await opened();

    await post(pikku, "other.example", "Hello.");

    const down = await send(pressed("take-down", { id: "1" }));
    const during = await desk();
    const back = await send(pressed("put-back", { id: "1" }));
    const after = await desk();

    expect(down.status).toBe(303);
    expect(during.markup).toContain("Letter 1, taken down");
    expect(during.markup).toContain('action="/dashboard/put-back"');
    expect(back.status).toBe(303);
    expect(after.markup).toContain("Letter 1, posted");
  });

  it("do nothing when what they name is not there or makes no sense", async () => {
    await opened();

    const statuses = await statusesOf([
      pressed("take-down", { id: "9" }),
      pressed("put-back", { id: "9" }),
      pressed("take-down", {}),
      pressed("take-down", { id: "0" }),
      pressed("put-back", { id: "one" }),
      pressed("suspend", {}),
      pressed("suspend", { domain: "Not A Domain" }),
      pressed("restore", {}),
    ]);

    expect(statuses).toStrictEqual([404, 404, 400, 400, 400, 400, 400, 400]);
  });

  it("count only when pressed on the page itself", async () => {
    const { pikku } = await opened();
    const named = { domain: "pikku.example" };
    const foreign = pressed("suspend", named, "https://elsewhere.example");
    const elsewhere = await pageOf(await send(foreign));
    const unsaid = await send(pressed("suspend", named, null));
    const posted = await post(pikku, "other.example", "Hello.");

    expect(elsewhere.status).toBe(403);
    expect(elsewhere.markup).toContain("That did not come from this page");
    expect(unsaid.status).toBe(403);
    // Nothing was done.
    expect(posted.status).toBe(201);
  });

  it("count for nothing without the secret, wherever they are pressed", async () => {
    const { pikku } = await opened();
    const request = pressed("suspend", { domain: "pikku.example" });

    request.headers.set("Authorization", basic("not-the-secret-at-all"));

    const refused = await send(request);
    const posted = await post(pikku, "other.example", "Hello.");

    expect(refused.status).toBe(401);
    expect(posted.status).toBe(201);
  });
});
