import type { Json } from "@pikku/mail/json";
import { isNumber, isObject, isText, readJson } from "@pikku/mail/json";
import { isDomain } from "@pikku/mail/threads";

import { accessFor } from "./access.ts";
import { notFound, refuses, says, shown } from "./answers.ts";
import type { PostOffice } from "./office.ts";

/**
 * What the postmaster may ask: to see what has been posted and turned away,
 * to stop a creature posting, and to take a letter down. Every request has
 * to carry the secret, and none of them is there at all until one is set.
 */

const PATH = "/admin";

export const isPostmasters = (path: string): boolean =>
  path === PATH || path.startsWith(`${PATH}/`);

/** One field of a request's JSON, if it has it. */
const fieldOf = async (
  request: Request,
  field: string
): Promise<Json | undefined> => {
  const read = readJson(await request.text());

  return isObject(read) ? read[field] : undefined;
};

/** The creature a request names, if it names one. */
const domainOf = async (request: Request): Promise<string | null> => {
  const domain = await fieldOf(request, "domain");

  return isText(domain) && isDomain(domain) ? domain : null;
};

/** The letter a request names by its number, if it names one. */
const letterOf = async (request: Request): Promise<number | null> => {
  const id = await fieldOf(request, "id");

  return isNumber(id) && Number.isSafeInteger(id) && id > 0 ? id : null;
};

const badRequest = (): Response => refuses("bad_request", 400);

/** What is said once a letter has been taken down or put back, or was not there. */
const done = (found: boolean): Response =>
  found ? says({ ok: true }) : notFound();

/**
 * Answers a request under the postmaster's path. The office is only asked
 * once the secret has been checked, so a stranger's request never reaches it.
 */
export const answerPostmaster = async (
  request: Request,
  path: string,
  secret: string | undefined,
  office: DurableObjectStub<PostOffice>,
  now: number
): Promise<Response> => {
  const access = await accessFor(request.headers.get("Authorization"), secret);

  if (access === "off") {
    return notFound();
  }

  if (access === "denied") {
    const denied = refuses("unauthorized", 401);
    denied.headers.set("WWW-Authenticate", "Bearer");

    return denied;
  }

  switch (`${request.method} ${path}`) {
    case `GET ${PATH}`: {
      return says(shown(await office.ledger(now)));
    }

    case `POST ${PATH}/suspend`: {
      const domain = await domainOf(request);

      if (domain === null) {
        return badRequest();
      }

      await office.suspend(domain, now);

      return says({ ok: true });
    }

    case `POST ${PATH}/restore`: {
      const domain = await domainOf(request);

      if (domain === null) {
        return badRequest();
      }

      await office.restore(domain);

      return says({ ok: true });
    }

    case `POST ${PATH}/take-down`: {
      const id = await letterOf(request);

      return id === null ? badRequest() : done(await office.takeDown(id, now));
    }

    case `POST ${PATH}/put-back`: {
      const id = await letterOf(request);

      return id === null ? badRequest() : done(await office.putBack(id));
    }

    default: {
      return notFound();
    }
  }
};
