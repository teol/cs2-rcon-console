import { describe, expect, it } from "vitest";
import { isAppUrl, isExternalWebUrl } from "./navigation.js";

const ORIGIN = "http://127.0.0.1:5000";

describe("isAppUrl", () => {
  it.each([
    ["http://127.0.0.1:5000/", true],
    ["http://127.0.0.1:5000/auth/token?token=x", true],
    ["http://127.0.0.1:5001/", false],
    ["http://127.0.0.1:5000.evil.example/", false],
    ["http://127.0.0.1:5000@evil.example/", false],
    ["file:///etc/passwd", false],
    ["nope", false],
  ])("%s -> %s", (url, expected) => {
    expect(isAppUrl(url, ORIGIN)).toBe(expected);
  });
});

describe("isExternalWebUrl", () => {
  it.each([
    ["https://example.com", true],
    ["http://example.com", true],
    ["file:///C:/Windows/System32/calc.exe", false],
    ["javascript:alert(1)", false],
    ["steam://run/730", false],
    ["nope", false],
  ])("%s -> %s", (url, expected) => {
    expect(isExternalWebUrl(url)).toBe(expected);
  });
});
