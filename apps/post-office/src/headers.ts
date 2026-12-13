/**
 * What goes with everything the post office answers, whatever it is. It
 * answers with data and never with a page, so a browser is told four things
 * about each answer: to take it for what it says it is, to load and run
 * nothing from it, to show it inside no other site's page, and to say
 * nothing of it to wherever a link from it leads.
 */
const WITH_EVERYTHING: ReadonlyMap<string, string> = new Map([
  ["Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'"],
  ["Referrer-Policy", "no-referrer"],
  ["X-Content-Type-Options", "nosniff"],
  ["X-Frame-Options", "DENY"],
]);

/** An answer of the post office's, with what goes with every one of them. */
export const guarded = (response: Response): Response => {
  const answer = new Response(response.body, response);

  for (const [name, value] of WITH_EVERYTHING) {
    answer.headers.set(name, value);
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
