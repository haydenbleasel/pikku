import { describe, expect, it } from "vitest";

import { SECRET_MIN_LENGTH, accessFor, bearerOf } from "../src/access.ts";

const SECRET = "a-long-enough-secret";

describe("who may make the postmaster's requests", () => {
  it("is whoever carries the secret", async () => {
    await expect(accessFor(`Bearer ${SECRET}`, SECRET)).resolves.toBe(
      "allowed"
    );
  });

  it("is nobody who carries another, or none", async () => {
    await expect(
      accessFor("Bearer a-long-enough-secres", SECRET)
    ).resolves.toBe("denied");
    await expect(accessFor(`Bearer ${SECRET} `, SECRET)).resolves.toBe(
      "denied"
    );
    await expect(accessFor(SECRET, SECRET)).resolves.toBe("denied");
    await expect(accessFor(null, SECRET)).resolves.toBe("denied");
  });

  it("is nobody at all when no secret worth the name is set", async () => {
    const short = "x".repeat(SECRET_MIN_LENGTH - 1);

    await expect(accessFor("Bearer ", undefined)).resolves.toBe("off");
    await expect(accessFor("Bearer undefined", undefined)).resolves.toBe("off");
    await expect(accessFor(`Bearer ${short}`, short)).resolves.toBe("off");
    await expect(accessFor("Bearer ", "")).resolves.toBe("off");
  });
});

describe("what a request carries as a bearer", () => {
  it("is what follows the word, if anything does", () => {
    expect(bearerOf("Bearer a.b.c")).toBe("a.b.c");
    expect(bearerOf("Bearer ")).toBeNull();
    expect(bearerOf("Basic a.b.c")).toBeNull();
    expect(bearerOf(null)).toBeNull();
  });
});
