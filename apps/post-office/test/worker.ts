import { readJson } from "@pikku/mail/json";
import { env } from "cloudflare:workers";

import { postOffice, rosterFrom } from "../src/app.ts";

/**
 * The post office the tests run: the same Worker and the same Durable
 * Object as are deployed, with the creatures made up for the run as its
 * roster.
 */

export { PostOffice } from "../src/office.ts";

export default postOffice(rosterFrom(readJson(env.TEST_CREATURES)));
