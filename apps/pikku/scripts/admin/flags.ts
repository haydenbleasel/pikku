import { parseArgs } from "node:util";

/**
 * What was typed after `bun run admin`, made out: the command, the words
 * that follow it and the flags.
 */
export interface Typed {
  /** The command, if one was given. */
  command: string | undefined;
  /** The words that follow the command. */
  words: string[];
  help: boolean;
  json: boolean;
  live: boolean;
  /** What `--limit` was given, if it was. */
  limit: string | undefined;
  /** What `--to` was given, if it was. */
  to: string | undefined;
}

export type Read = { ok: true; typed: Typed } | { ok: false; why: string };

/** What follows the first sentence of what `parseArgs` says is wrong. */
const AFTER_FIRST_SENTENCE = /\. .*$/su;

/**
 * Makes out what was typed. A flag there is not, or one with nothing after
 * it that needs something, is said in a plain line and not thrown: so is a
 * sentence that begins with a dash, which reads as a flag.
 */
export const readArgs = (args: readonly string[]): Read => {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      args: [...args],
      options: {
        help: { default: false, type: "boolean" },
        json: { default: false, type: "boolean" },
        limit: { type: "string" },
        live: { default: false, type: "boolean" },
        to: { type: "string" },
      },
    });

    const [command, ...words] = positionals;

    return {
      ok: true,
      typed: {
        command,
        help: values.help,
        json: values.json,
        limit: values.limit,
        live: values.live,
        to: values.to,
        words,
      },
    };
  } catch (error) {
    const cause = error instanceof Error ? error.message : String(error);
    const what = cause.replace(AFTER_FIRST_SENTENCE, "").replace(/\.$/u, "");

    return {
      ok: false,
      why: `${what}. --help shows what there is. To make something happen that begins with a dash, put -- before the sentence.`,
    };
  }
};
