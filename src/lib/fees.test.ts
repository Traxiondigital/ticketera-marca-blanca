import { describe, expect, it } from "vitest";
import { formatBps, parsePercentToBps } from "./fees";

describe("parsePercentToBps", () => {
  it.each([
    ["4", 400],
    ["3,5", 350],
    ["3.75", 375],
    [" 4 % ", 400],
    ["0", 0],
    ["100", 10000],
    ["0,05", 5],
  ])("%s → %d", (input, expected) => {
    expect(parsePercentToBps(input)).toBe(expected);
  });

  it.each(["", "abc", "-1", "100,01", "101", "3,555", "1e2", "4,"])("rechaza %s", (input) => {
    expect(parsePercentToBps(input)).toBeNull();
  });
});

describe("formatBps", () => {
  it.each([
    [400, "4%"],
    [350, "3,5%"],
    [375, "3,75%"],
    [5, "0,05%"],
    [0, "0%"],
  ])("%d → %s", (input, expected) => {
    expect(formatBps(input)).toBe(expected);
  });

  it("es inversa de parsePercentToBps", () => {
    for (const bps of [0, 1, 99, 400, 1234, 10000]) {
      expect(parsePercentToBps(formatBps(bps))).toBe(bps);
    }
  });
});
