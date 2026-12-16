import { describe, expect, it } from "vitest";
import { assertClp, formatClp, parseClp } from "./clp";

describe("assertClp", () => {
  it("acepta enteros no negativos", () => {
    expect(assertClp(0)).toBe(0);
    expect(assertClp(15000)).toBe(15000);
  });

  it.each([10.5, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    "rechaza %s",
    (amount) => {
      expect(() => assertClp(amount)).toThrow(RangeError);
    },
  );
});

describe("formatClp", () => {
  it("usa separador de miles chileno y no muestra decimales", () => {
    expect(formatClp(15000)).toBe("$15.000");
    expect(formatClp(1250000)).toBe("$1.250.000");
  });

  it("rechaza montos con decimales", () => {
    expect(() => formatClp(99.9)).toThrow(RangeError);
  });
});

describe("parseClp", () => {
  it.each([
    ["15000", 15000],
    ["15.000", 15000],
    ["$ 1.250.000", 1250000],
    ["0", 0],
  ])("%s → %d", (input, expected) => {
    expect(parseClp(input)).toBe(expected);
  });

  it.each(["", "15,5", "15.00", "1.5000", "-100", "quince", "15000.5"])("rechaza %s", (input) => {
    expect(parseClp(input)).toBeNull();
  });
});
