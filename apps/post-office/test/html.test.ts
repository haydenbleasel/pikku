import { describe, expect, it } from "vitest";

import { NOTHING, escaped, html, wordsOf } from "../src/pages/html.ts";

describe("words on a page", () => {
  it("are written out so that no mark in them means anything to a browser", () => {
    expect(escaped(`<b onclick="x">Tom & 'Jerry'</b>`)).toBe(
      "&lt;b onclick=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/b&gt;"
    );
    expect(escaped("Plain words.")).toBe("Plain words.");
  });
});

describe("a piece of a page", () => {
  it("takes what the code wrote as markup, and what is set into it as words", () => {
    const words = "<script>alert(1)</script>";

    expect(html`<p class="words">${words}</p>`.markup).toBe(
      '<p class="words">&lt;script&gt;alert(1)&lt;/script&gt;</p>'
    );
  });

  it("keeps words from breaking out of where they are set", () => {
    const address = `" onmouseover="x`;

    expect(html`<a href="${address}">A link</a>`.markup).toBe(
      '<a href="&quot; onmouseover=&quot;x">A link</a>'
    );
  });

  it("sets in a number, a piece and a list of pieces as they are", () => {
    const piece = html`<em>${"a & b"}</em>`;
    const pieces = [html`<b>One</b>`, html`<b>Two</b>`];

    expect(html`${3}`.markup).toBe("3");
    expect(html`${piece}`.markup).toBe("<em>a &amp; b</em>");
    expect(html`${pieces}`.markup).toBe("<b>One</b><b>Two</b>");
    expect(html`${NOTHING}`.markup).toBe("");
    expect(html`Nothing set in.`.markup).toBe("Nothing set in.");
  });

  it("sets a letter's words down with nothing added before or after them", () => {
    // Where they are shown, every space and line of a letter is kept, so
    // one that the page added would be shown as if it had been written.
    expect(wordsOf("One.\n\nTwo & <three>.").markup).toBe(
      '<p class="letter-words">One.\n\nTwo &amp; &lt;three&gt;.</p>'
    );
  });
});
