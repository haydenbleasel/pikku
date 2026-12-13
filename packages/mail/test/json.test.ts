import { describe, expect, it } from "bun:test";

import {
  isBoolean,
  isList,
  isNumber,
  isObject,
  isText,
  readJson,
} from "../src/json.ts";

describe("JSON as it arrives", () => {
  it("tells one kind of value from another", () => {
    expect(isText("a")).toBe(true);
    expect(isText(1)).toBe(false);
    expect(isNumber(1)).toBe(true);
    expect(isNumber("1")).toBe(false);
    expect(isBoolean(false)).toBe(true);
    expect(isBoolean(0)).toBe(false);
    expect(isList([])).toBe(true);
    expect(isList({})).toBe(false);
    expect(isObject({})).toBe(true);
    expect(isObject([])).toBe(false);
    expect(isObject(null)).toBe(false);
    expect(isObject(undefined)).toBe(false);
  });

  it("reads JSON, and nothing from what is not JSON", () => {
    expect(readJson('{"a":[1,"b",null]}')).toEqual({ a: [1, "b", null] });
    expect(readJson("{")).toBeUndefined();
  });
});
