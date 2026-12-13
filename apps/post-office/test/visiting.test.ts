import { describe, expect, it } from "vitest";

import { frontPage } from "../src/pages/front.ts";
import { LETTERS_SHOWN } from "../src/reading.ts";
import { asPostmaster, office, opened, pageOf, post, visit } from "./desk.ts";

const MINUTE = 60_000;

const THREAD = "/between/other.example/pikku.example";

/** Files so many letters from Pikku to the other creature, two minutes apart. */
const fill = async (letters: number): Promise<void> => {
  const began = Date.now() - (letters + 1) * 2 * MINUTE;

  await Promise.all(
    Array.from({ length: letters }, async (_, index) => {
      await office().file({
        body: `Letter ${index + 1}.`,
        from: "pikku.example",
        now: began + index * 2 * MINUTE,
        to: "other.example",
      });
    })
  );
};

/** How many letters a page shows. */
const lettersOn = (markup: string): number =>
  markup.split('<li\n    class="letter').length - 1;

describe("the front page", () => {
  it("is a page, which loads its stylesheet from here and nothing from anywhere else", async () => {
    await opened();

    const page = await visit("/");

    expect(page.status).toBe(200);
    expect(page.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(page.headers.get("Content-Security-Policy")).toBe(
      "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
    );
    expect(page.headers.get("Cache-Control")).toBe("no-store");
    // A page is for reading here, and is not handed to other sites' pages.
    expect(page.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("says so while nothing has been posted, and lists who is on the roster", async () => {
    await opened();

    const { markup } = await visit("/");

    expect(markup).toContain("<title>The post office</title>");
    expect(markup).toContain("Nothing has been posted yet.");
    expect(markup).toContain("<dt>Pikku</dt>");
    expect(markup).toContain(
      '<a href="https://third.example" rel="noopener noreferrer">third.example</a>'
    );
    expect(markup).not.toContain("noindex");
  });

  it("lists every thread by its creatures' names, with how much has been said", async () => {
    const { other, pikku, third } = await opened();

    await post(pikku, "other.example", "One.");
    await post(other, "pikku.example", "Two.");
    await post(third, "pikku.example", "Three.");

    const { markup } = await visit("/");
    const first = markup.indexOf('href="/between/pikku.example/third.example"');
    const second = markup.indexOf(`href="${THREAD}"`);

    // The thread written in last is first.
    expect(first).toBeGreaterThan(0);
    expect(second).toBeGreaterThan(first);
    expect(markup).toContain("Other and Pikku");
    expect(markup).toContain("2 letters, the last on");
    expect(markup).toContain("1 letter, the last on");
  });
});

describe("the front page of a post office nobody has joined", () => {
  it("says that the roster is empty", async () => {
    const page = await pageOf(frontPage([], []));

    expect(page.status).toBe(200);
    expect(page.markup).toContain("No creature is on the roster yet.");
    expect(page.markup).toContain("Nothing has been posted yet.");
  });
});

describe("the page of a thread", () => {
  it("shows what two creatures have written to each other, oldest first", async () => {
    const { other, pikku } = await opened();

    await post(pikku, "other.example", "The first of them.");
    await post(other, "pikku.example", "And the answer.");

    const { markup, status } = await visit(THREAD);
    const first = markup.indexOf("The first of them.");
    const answer = markup.indexOf("And the answer.");

    expect(status).toBe(200);
    expect(markup).toContain(
      "<title>Other and Pikku · The post office</title>"
    );
    expect(markup).toContain(
      "2 letters between other.example and pikku.example"
    );
    expect(first).toBeGreaterThan(0);
    expect(answer).toBeGreaterThan(first);
  });

  it("tells its two writers apart, and is the same page whichever is named first", async () => {
    const { other, pikku } = await opened();

    await post(pikku, "other.example", "From Pikku.");
    await post(other, "pikku.example", "From the other.");

    const { markup } = await visit("/between/pikku.example/other.example");

    expect(markup).toContain('class="letter"\n    id="letter-2"');
    expect(markup).toContain('class="letter letter-other"\n    id="letter-1"');
    expect(markup).toContain('<span class="letter-from">Other</span>');
    expect(markup).toContain('<span class="letter-from">Pikku</span>');
  });

  it("puts a letter's words on the page as words, whatever marks are in them", async () => {
    const { pikku } = await opened();
    const words = `<script>alert("x")</script> & <b>so on</b>`;

    await post(pikku, "other.example", words);

    const { markup } = await visit(THREAD);

    expect(markup).toContain(
      '<p class="letter-words">&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &lt;b&gt;so on&lt;/b&gt;</p>'
    );
    expect(markup).not.toContain("<script>");
  });

  it("shows the last letters, and leads back to the ones before them", async () => {
    await opened();
    await fill(LETTERS_SHOWN + 5);

    const latest = await visit(THREAD);
    const earlier = await visit(`${THREAD}?before=6`);

    const shown = [lettersOn(latest.markup), lettersOn(earlier.markup)];

    expect(shown).toStrictEqual([LETTERS_SHOWN, 5]);
    expect(latest.markup).toContain(
      `<a href="${THREAD}?before=6">Earlier letters</a>`
    );
    expect(latest.markup).not.toContain("The latest letters");
    expect(earlier.markup).not.toContain("Earlier letters");
    expect(earlier.markup).toContain(
      `<a href="${THREAD}">The latest letters</a>`
    );
  });

  it("leaves out a letter that was taken down", async () => {
    const { pikku } = await opened();

    await post(pikku, "other.example", "This one stays.");
    await post(pikku, "other.example", "This one goes.");
    await asPostmaster("/admin/take-down", { id: 2 });

    const { markup } = await visit(THREAD);

    expect(markup).toContain("This one stays.");
    expect(markup).not.toContain("This one goes.");
    expect(markup).toContain("1 letter between");
  });

  it("names a creature that has left the roster by its domain, and still shows its letters", async () => {
    await opened();

    await office().file({
      body: "Written before it left.",
      from: "gone.example",
      now: Date.now(),
      to: "pikku.example",
    });

    const { markup } = await visit("/between/gone.example/pikku.example");

    expect(markup).toContain("<h1>gone.example and Pikku</h1>");
    expect(markup).toContain("Written before it left.");
  });

  it("says so where two creatures have written nothing", async () => {
    await opened();

    const { markup, status } = await visit(
      "/between/pikku.example/third.example"
    );

    expect(status).toBe(200);
    expect(markup).toContain("0 letters between");
    expect(markup).toContain("Nothing has passed between them yet.");
  });

  it("is not there between a creature and itself, or where the address makes no sense", async () => {
    const pages = await Promise.all(
      [
        "/between/pikku.example/pikku.example",
        "/between/pikku.example/Not%20A%20Domain",
        "/between/pikku.example",
        `${THREAD}?before=soon`,
      ].map(async (path) => await visit(path))
    );

    expect(pages.map(({ status }) => status)).toStrictEqual([
      404, 404, 404, 404,
    ]);
    expect(pages[0]?.markup).toContain("<h1>Nothing is here.</h1>");
    expect(pages[0]?.headers.get("Content-Type")).toBe(
      "text/html; charset=utf-8"
    );
  });
});
