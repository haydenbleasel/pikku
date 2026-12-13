/**
 * Whose a request is. One Worker answers for two things: the world, and the
 * site that shows it. Nearly all of the site is plain files, but a little of
 * it is worked out when asked for, and that part lives under `/api/` beside
 * the world's own answers. This is the one place that says which is which,
 * for the deployed Worker and for the server that stands in for it while the
 * site is being worked on.
 */

import { WELL_KNOWN } from "@pikku/mail/roster";

/** The docs' assistant, which Blume builds and answers. */
const ASSISTANT = "/api/ask";

/** The docs as JSON, and the search over them: Blume's too. */
const DOCS = "/api/docs/";

/**
 * The API's reference, which is pages of the site. The reference is at
 * `/api`, and Blume gives each tag of `openapi.yaml` a folder of pages under
 * it. A tag is never named for anything the world answers, so no request to
 * the world begins with one of these.
 */
const REFERENCE = ["/api/reading/", "/api/giving/", "/api/looking-after/"];

/** The site's own addresses under `/api/`. */
const isSites = (pathname: string): boolean =>
  pathname === ASSISTANT ||
  pathname.startsWith(DOCS) ||
  REFERENCE.some((folder) => pathname.startsWith(folder));

/**
 * Whether the world answers this path itself: the live connection to it,
 * everything under `/api/` that is not the site's, and the address a post
 * office reads Pikku's key from.
 */
export const isWorlds = (pathname: string): boolean =>
  pathname.startsWith("/agents/") ||
  pathname === WELL_KNOWN ||
  (pathname.startsWith("/api/") && !isSites(pathname));
