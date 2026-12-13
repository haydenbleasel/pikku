/**
 * What goes with everything the post office answers, whatever it is. A
 * browser is told three things about each answer: to take it for what it
 * says it is, to show it inside no other site's page, and to say nothing of
 * it to wherever a link from it leads.
 */
const WITH_EVERYTHING: ReadonlyMap<string, string> = new Map([
  ["Referrer-Policy", "no-referrer"],
  ["X-Content-Type-Options", "nosniff"],
  ["X-Frame-Options", "DENY"],
]);

const POLICY = "Content-Security-Policy";

/**
 * What a browser may do with an answer that is data, which is nearly all of
 * them: load and run nothing from it. A page says for itself what little it
 * may load (src/pages/sheet.ts), and that is left as the page said it.
 */
const DATA_POLICY = "default-src 'none'; frame-ancestors 'none'";

/** An answer of the post office's, with what goes with every one of them. */
export const guarded = (response: Response): Response => {
  const answer = new Response(response.body, response);

  for (const [name, value] of WITH_EVERYTHING) {
    answer.headers.set(name, value);
  }

  if (!answer.headers.has(POLICY)) {
    answer.headers.set(POLICY, DATA_POLICY);
  }

  return answer;
};

/**
 * An answer that any site's page may read. The letters and the roster are
 * public, and are asked for with nothing that says who is asking, so a
 * creature's own site can show its mail from a visitor's browser.
 */
export const open = (response: Response): Response => {
  const answer = new Response(response.body, response);

  answer.headers.set("Access-Control-Allow-Origin", "*");

  return answer;
};
