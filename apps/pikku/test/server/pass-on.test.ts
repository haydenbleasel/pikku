import { describe, expect, it, mock } from "bun:test";

import { passOn } from "../../src/server/pass-on.ts";

const WORLD = "http://localhost:8787";

/** A stand-in for `fetch` that keeps what it was sent. */
const worldAnswering = (answer: Response) => {
  const sent: { request: Request; init?: RequestInit }[] = [];

  const send = mock<typeof fetch>((input, init) => {
    if (!(input instanceof Request)) {
      throw new TypeError("The world was sent an address, not a request.");
    }

    sent.push({ init, request: input });

    return Promise.resolve(answer);
  });

  return { send, sent };
};

/** A gift on its way to the world, sent from a page at this address. */
const giftFrom = (origin: string): Request =>
  new Request("http://localhost:4321/api/gifts", {
    body: "kind=note",
    headers: { origin },
    method: "POST",
  });

describe("passing a request on to the world", () => {
  it("sends the same path and question to the world's address", async () => {
    const { send, sent } = worldAnswering(new Response("ok"));
    await passOn(
      new Request("http://localhost:4321/api/diary?day=3"),
      WORLD,
      send
    );

    expect(sent).toHaveLength(1);
    expect(sent[0]?.request.url).toBe("http://localhost:8787/api/diary?day=3");
    expect(sent[0]?.request.method).toBe("GET");
  });

  it("keeps the method, the headers and what was sent with it", async () => {
    const { send, sent } = worldAnswering(new Response("ok"));

    const request = new Request("http://localhost:4321/api/admin/pause", {
      body: "paused=1",
      headers: { authorization: "Bearer a-secret-made-up-for-the-test" },
      method: "POST",
    });

    await passOn(request, WORLD, send);

    const onward = sent[0]?.request;
    expect(onward?.method).toBe("POST");
    expect(onward?.headers.get("authorization")).toBe(
      "Bearer a-secret-made-up-for-the-test"
    );
    await expect(onward?.text()).resolves.toBe("paused=1");
  });

  it("says a request from the site's own pages came from the world's", async () => {
    const { send, sent } = worldAnswering(new Response("ok"));

    await passOn(giftFrom("http://localhost:4321"), WORLD, send);
    await passOn(giftFrom("https://elsewhere.example"), WORLD, send);

    expect(
      sent.map(({ request }) => request.headers.get("origin"))
    ).toStrictEqual(["http://localhost:8787", "https://elsewhere.example"]);
  });

  it("asks for the live connection as a WebSocket still", async () => {
    const { send, sent } = worldAnswering(new Response("ok"));

    const request = new Request(
      "http://localhost:4321/agents/creature-agent/pikku",
      { headers: { upgrade: "websocket" } }
    );

    await passOn(request, WORLD, send);

    expect(sent[0]?.request.url).toBe(
      "http://localhost:8787/agents/creature-agent/pikku"
    );
    expect(sent[0]?.request.headers.get("upgrade")).toBe("websocket");
  });

  it("answers with what the world answered", async () => {
    const answer = new Response("the diary", { status: 200 });
    const { send } = worldAnswering(answer);

    await expect(
      passOn(new Request("http://localhost:4321/api/diary"), WORLD, send)
    ).resolves.toBe(answer);
  });

  it("leaves a redirect for the browser to follow", async () => {
    const { send, sent } = worldAnswering(new Response("ok"));
    await passOn(new Request("http://localhost:4321/api/diary"), WORLD, send);

    expect(sent[0]?.init?.redirect).toBe("manual");
  });

  it("says so when the world is not answering", async () => {
    const send = mock<typeof fetch>(() =>
      Promise.reject(new TypeError("fetch failed"))
    );

    const answer = await passOn(
      new Request("http://localhost:4321/api/diary"),
      WORLD,
      send
    );

    expect(answer.status).toBe(502);
    await expect(answer.text()).resolves.toContain(WORLD);
  });

  it("sends nothing anywhere when nothing says where the world is", async () => {
    const { send } = worldAnswering(new Response("ok"));

    const answer = await passOn(
      new Request("http://localhost:4321/api/diary"),
      undefined,
      send
    );

    expect(answer.status).toBe(502);
    expect(send).not.toHaveBeenCalled();
  });
});
