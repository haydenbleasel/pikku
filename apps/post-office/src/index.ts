import roster from "../roster.json";
import { postOffice, rosterFrom } from "./app.ts";

/**
 * The post office as it is deployed: the Worker, with the roster that is in
 * the repository, and the Durable Object that keeps the letters.
 */

export { PostOffice } from "./office.ts";

export default postOffice(rosterFrom(roster));
