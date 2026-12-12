import { describe, it, expect } from "vitest";
import { parseId, validateTitle, validateCreate, validateUpdate } from "../src/validate.js";

describe("parseId", () => {
  it("accepts", () => {
    expect(parseId("1")).toBe(1);
    expect(parseId("2147483647")).toBe(2147483647);
  });
  it.each(["0", "-1", "1.5", "abc", "", "2147483648", "99999999999", "1e3"])("rejects %j", (v) =>
    expect(parseId(v)).toBeNull());
});

describe("validateTitle", () => {
  it("trims", () => expect(validateTitle("  hi  ")).toEqual({ value: "hi" }));
  it.each(["", "   ", "\t\n", "\n", 123, null, undefined, ["a"], "a\u0000b"])("rejects %j", (v) =>
    expect(validateTitle(v)).toHaveProperty("error"));
  it("length in code points", () => {
    expect(validateTitle("x".repeat(200))).toHaveProperty("value");
    expect(validateTitle("x".repeat(201))).toHaveProperty("error");
    expect(validateTitle("😀".repeat(200))).toHaveProperty("value");
    expect(validateTitle("😀".repeat(201))).toHaveProperty("error");
    expect(validateTitle("x".repeat(200) + "   ")).toHaveProperty("value");
  });
});

describe("validateCreate", () => {
  it("ok", () => expect(validateCreate({ title: "a" })).toEqual({ value: "a" }));
  it.each([null, [], "str", {}])("rejects %j", (v) => expect(validateCreate(v)).toHaveProperty("error"));
});

describe("validateUpdate", () => {
  it("ok", () => {
    expect(validateUpdate({ done: true })).toEqual({ value: { title: null, done: true } });
    expect(validateUpdate({ title: " a " })).toEqual({ value: { title: "a", done: null } });
  });
  it.each([{}, null, [], { done: "true" }, { done: null }, { done: 1 }, { title: "\t\n" }, { title: "   ", done: true }])(
    "rejects %j", (v) => expect(validateUpdate(v)).toHaveProperty("error"));
});
