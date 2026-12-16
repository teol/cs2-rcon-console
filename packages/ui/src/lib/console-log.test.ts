import { describe, expect, it } from "vitest";
import { ConsoleLog, MAX_CONSOLE_LINES, formatTimestamp } from "./console-log.svelte";

describe("formatTimestamp", () => {
  it.each([
    [[14, 5, 9], "14:05:09"],
    [[0, 0, 0], "00:00:00"],
    [[23, 59, 59], "23:59:59"],
  ])("formats %j as %s", ([h, m, s], expected) => {
    expect(formatTimestamp(new Date(2024, 2, 1, h, m, s).getTime())).toBe(expected);
  });
});

describe("ConsoleLog", () => {
  it("drops the oldest lines past the limit", () => {
    const log = new ConsoleLog();
    for (let i = 0; i < MAX_CONSOLE_LINES + 100; i++) log.add(`line ${i}`);
    expect(log.lines).toHaveLength(MAX_CONSOLE_LINES);
    expect(log.lines[0].text).toBe("line 100");
  });

  it("keeps line ids unique after clearing", () => {
    const log = new ConsoleLog();
    log.add("a");
    const { id } = log.lines[0];
    log.clear();
    expect(log.lines.map((line) => line.text)).toEqual(["Console cleared."]);
    expect(log.lines[0].id).not.toBe(id);
  });
});
