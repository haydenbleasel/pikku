/**
 * JSON as it arrives, before anything is made of it. A token, a roster and
 * the body of a request are each read into this first, and whoever asked
 * then takes the fields it knows with the checks below, so that nothing
 * from outside is simply believed.
 */

/** Anything JSON can hold. */
export type Json = string | number | boolean | null | Json[] | JsonObject;

/** A JSON object: named fields, each of which may hold anything JSON can. */
export interface JsonObject {
  [field: string]: Json;
}

export const isText = (value: Json | undefined): value is string =>
  typeof value === "string";

export const isNumber = (value: Json | undefined): value is number =>
  typeof value === "number";

export const isBoolean = (value: Json | undefined): value is boolean =>
  typeof value === "boolean";

export const isList = (value: Json | undefined): value is Json[] =>
  Array.isArray(value);

export const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Reads JSON from text. Undefined if the text is not JSON. */
export const readJson = (text: string): Json | undefined => {
  try {
    const read: Json = JSON.parse(text);

    return read;
  } catch {
    return undefined;
  }
};
