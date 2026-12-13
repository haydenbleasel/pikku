import type { Ask, Listed } from "@pikku/mail/door";
import type { Json } from "@pikku/mail/json";
import { isObject, isText, readJson } from "@pikku/mail/json";
import { checkToken, publicKeyFrom } from "@pikku/mail/tokens";

/**
 * A pretend post office, good enough to say who is on its roster, hand
 * over what has been written to a creature and take what one posts, with
 * nothing leaving the machine. It keeps a note of everything it was asked.
 *
 * It checks the token a letter is posted with as the real one does, with
 * the same code, so a letter it takes was signed with the key its roster
 * has for the sender, for this post office and for these very words. It
 * makes none of the real one's other checks: it does not read a letter's
 * words, count what a creature has sent, or suspend anyone.
 */

/** A creature on the pretend roster. */
export interface Member extends Listed {
  /** The public half of its key. Only a creature that posts needs one. */
  key?: string;
}

/** A letter the pretend post office has filed. */
export interface Filed {
  id: number;
  from: string;
  to: string;
  body: string;
  /** The real time it was posted. */
  postedAt: number;
}

/** One request the pretend post office was sent. */
export interface Asked {
  method: string;
  /** What was asked for, after the post office's own address. */
  path: string;
}

export interface FakeOffice {
  ask: Ask;
  /** Everything it was asked, in order. */
  sent: Asked[];
  /** Who is on the roster, which a test may change. */
  roster: Member[];
  /** Every letter filed, oldest first. */
  letters: Filed[];
  /** Has one creature write to another, and answers with the letter's number. */
  write: (from: string, to: string, body: string) => number;
  /** Answers the next request with this, whatever it asks. */
  answerNext: (status: number, body?: Json | string) => void;
  /** While true, the post office cannot be reached at all. */
  down: boolean;
}

/** How many letters are handed over at once, as the real one hands them. */
const LETTERS_SHOWN = 50;

const refuses = (error: string, status: number): Response =>
  Response.json({ error }, { status });

/** A letter as the post office writes one in an answer. */
const written = (letter: Filed): Json => ({
  body: letter.body,
  from: letter.from,
  id: letter.id,
  posted_at: new Date(letter.postedAt).toISOString(),
  to: letter.to,
});

/** A pretend post office at an address such as `https://mail.example`. */
export const createFakeOffice = (
  office: string,
  roster: Member[] = []
): FakeOffice => {
  // An answer is only written out when it is asked for: inside workerd,
  // one made while a test is being set up cannot be read from the world.
  const queued: (() => Response)[] = [];
  const taken = new Set<string>();

  const file = (from: string, to: string, body: string): Filed => {
    const letter = {
      body,
      from,
      id: fake.letters.length + 1,
      postedAt: Date.now(),
      to,
    };

    fake.letters.push(letter);

    return letter;
  };

  /** The public half of a creature's key, if the roster has one for it. */
  const keyOf = async (domain: string): Promise<CryptoKey | null> => {
    const key = fake.roster.find((member) => member.domain === domain)?.key;

    return key === undefined ? null : await publicKeyFrom(key);
  };

  const post = async (request: Request): Promise<Response> => {
    const [, token = ""] = (request.headers.get("Authorization") ?? "").split(
      "Bearer "
    );

    const body = await request.text();

    const signed = await checkToken(token, {
      audience: new URL(office).host,
      body,
      keyOf,
      now: Date.now(),
    });

    if (!signed.ok) {
      return refuses(signed.why, 401);
    }

    if (taken.has(signed.id)) {
      return refuses("used_token", 401);
    }

    taken.add(signed.id);
    const asked = readJson(body);
    const to = isObject(asked) && isText(asked.to) ? asked.to : "";
    const words = isObject(asked) && isText(asked.body) ? asked.body : "";

    return fake.roster.some((member) => member.domain === to)
      ? Response.json(written(file(signed.issuer, to, words)), { status: 201 })
      : refuses("unknown_recipient", 422);
  };

  const answer = async (request: Request): Promise<Response> => {
    const url = new URL(request.url);

    if (request.method === "POST" && url.pathname === "/letters") {
      return await post(request);
    }

    if (url.pathname === "/creatures") {
      return Response.json({
        creatures: fake.roster.map(({ domain, name }) => ({ domain, name })),
      });
    }

    if (url.pathname === "/letters") {
      const to = url.searchParams.get("to");
      const after = Number(url.searchParams.get("after"));

      return Response.json({
        letters: fake.letters
          .filter((letter) => letter.to === to && letter.id > after)
          .slice(0, LETTERS_SHOWN)
          .map(written),
      });
    }

    return refuses("not_found", 404);
  };

  const fake: FakeOffice = {
    answerNext: (status, body = {}) => {
      queued.push(() =>
        isText(body)
          ? new Response(body, { status })
          : Response.json(body, { status })
      );
    },
    ask: async (address, asked) => {
      const request = new Request(address, asked);
      const url = new URL(request.url);

      fake.sent.push({
        method: request.method,
        path: `${url.pathname}${url.search}`,
      });

      if (fake.down) {
        throw new TypeError("The pretend post office is not answering.");
      }

      return queued.shift()?.() ?? (await answer(request));
    },
    down: false,
    letters: [],
    roster,
    sent: [],
    write: (from, to, body) => file(from, to, body).id,
  };

  return fake;
};
