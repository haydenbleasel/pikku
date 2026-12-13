/**
 * What goes with everything the world answers, whatever it is. The world
 * answers with data and with pictures and never with a page, so a browser is
 * told four things about each answer: to take it for what it says it is, to
 * load and run nothing from it, to show it inside no other site's page, and
 * to say nothing of it to wherever a link from it leads.
 */
const WITH_EVERYTHING: ReadonlyMap<string, string> = new Map([
  ["Referrer-Policy", "no-referrer"],
  ["X-Content-Type-Options", "nosniff"],
  ["X-Frame-Options", "DENY"],
]);

const POLICY = "Content-Security-Policy";

/** Nothing may be loaded or run from an answer, and nothing may frame it. */
const NOTHING_RUNS = "default-src 'none'; frame-ancestors 'none'";

/** The status of the answer that opens a viewer's connection. */
const SWITCHING = 101;

/** An answer of the world's, with what goes with every one of them. */
export const guarded = (response: Response): Response => {
  // A connection being opened is nothing a browser shows, and its answer
  // carries the connection itself, which a copy would leave behind.
  if (response.status === SWITCHING) {
    return response;
  }

  const answer = new Response(response.body, response);

  for (const [name, value] of WITH_EVERYTHING) {
    answer.headers.set(name, value);
  }

  // An answer that says more than this about itself keeps what it says.
  if (!answer.headers.has(POLICY)) {
    answer.headers.set(POLICY, NOTHING_RUNS);
  }

  return answer;
};
