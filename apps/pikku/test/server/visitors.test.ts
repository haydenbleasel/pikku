import { describe, expect, it } from "bun:test";

import {
  VISITOR_COOKIE,
  cookieOf,
  markOf,
  newVisitorId,
  openVisitor,
  sealVisitor,
  visitorCookie,
  visitorOf,
} from "../../src/server/visitors.ts";

const SECRET = "a secret for the tests";

describe("a visitor's cookie", () => {
  it("opens to the visitor it was sealed for", async () => {
    const id = newVisitorId();
    const sealed = await sealVisitor(SECRET, id);

    await expect(openVisitor(SECRET, sealed)).resolves.toBe(id);
    expect(newVisitorId()).not.toBe(id);
  });

  it("does not open if it was changed, or sealed with another secret", async () => {
    const id = newVisitorId();
    const sealed = await sealVisitor(SECRET, id);
    const [, signature] = sealed.split(".");
    const other = `${newVisitorId()}.${signature}`;

    await expect(openVisitor(SECRET, other)).resolves.toBeNull();
    await expect(openVisitor("another", sealed)).resolves.toBeNull();
    await expect(openVisitor(SECRET, id)).resolves.toBeNull();
    await expect(openVisitor(SECRET, `${sealed}.more`)).resolves.toBeNull();
    await expect(openVisitor(SECRET, "")).resolves.toBeNull();
  });

  it("is found among a request's other cookies", () => {
    expect(cookieOf(`theme=dark; ${VISITOR_COOKIE}=abc.def; x=1`)).toBe(
      "abc.def"
    );
    expect(cookieOf("theme=dark")).toBeNull();
    expect(cookieOf(null)).toBeNull();
  });

  it("is kept from scripts, and from other sites' requests", () => {
    const cookie = visitorCookie("abc.def", true);

    expect(cookie).toContain(`${VISITOR_COOKIE}=abc.def`);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Secure");
    expect(visitorCookie("abc.def", false)).not.toContain("Secure");
  });
});

describe("the mark for where something was sent from", () => {
  const NETWORK = "2001:db8:12:34";
  const DAY = 20_000;

  it("is the same all day for one network, and tells one from another", async () => {
    const mark = await markOf(SECRET, NETWORK, DAY);

    await expect(markOf(SECRET, NETWORK, DAY)).resolves.toBe(mark);
    await expect(markOf(SECRET, "203.0.113.7", DAY)).resolves.not.toBe(mark);
  });

  it("is another the day after, so one day's cannot be tied to the next", async () => {
    const mark = await markOf(SECRET, NETWORK, DAY);

    await expect(markOf(SECRET, NETWORK, DAY + 1)).resolves.not.toBe(mark);
  });

  it("says nothing of the network, and cannot be made without the secret", async () => {
    const mark = await markOf(SECRET, NETWORK, DAY);

    expect(mark).toMatch(/^[\w-]{22}$/u);
    expect(mark).not.toContain("2001");
    await expect(markOf("another secret", NETWORK, DAY)).resolves.not.toBe(
      mark
    );
  });

  it("is no use as a visitor's cookie", async () => {
    const mark = await markOf(SECRET, NETWORK, DAY);
    const forged = `from:${DAY}:${NETWORK}.${mark}`;

    await expect(openVisitor(SECRET, forged)).resolves.toBeNull();
  });
});

describe("the visitor a request comes from", () => {
  it("is the one in the cookie, with nothing new to send back", async () => {
    const id = newVisitorId();
    const header = `${VISITOR_COOKIE}=${await sealVisitor(SECRET, id)}`;

    await expect(visitorOf(SECRET, header)).resolves.toStrictEqual({
      id,
      sealed: null,
    });
  });

  it("is a new one when there is no cookie, or a forged one", async () => {
    const fresh = await visitorOf(SECRET, null);
    const forged = await visitorOf(SECRET, `${VISITOR_COOKIE}=someone.else`);

    expect(fresh.sealed).not.toBeNull();
    await expect(openVisitor(SECRET, fresh.sealed ?? "")).resolves.toBe(
      fresh.id
    );
    expect(forged.id).not.toBe("someone");
    expect(forged.sealed).not.toBeNull();
  });
});
