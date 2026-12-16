import { describe, expect, it } from "vitest";
import { chileInputToDate, dateToChileInput, formatEventDate } from "./datetime";

describe("chileInputToDate", () => {
  it("en verano Chile está en UTC-3", () => {
    expect(chileInputToDate("2027-01-15T23:00")?.toISOString()).toBe("2027-01-16T02:00:00.000Z");
  });

  it("en invierno Chile está en UTC-4", () => {
    expect(chileInputToDate("2027-07-15T23:00")?.toISOString()).toBe("2027-07-16T03:00:00.000Z");
  });

  it.each(["", "2027-01-15", "15/01/2027 23:00", "2027-13-40T99:99"])("rechaza %s", (value) => {
    expect(chileInputToDate(value)).toBeNull();
  });
});

describe("dateToChileInput", () => {
  it("muestra el instante en hora de Chile", () => {
    expect(dateToChileInput("2027-01-16T02:00:00Z")).toBe("2027-01-15T23:00");
    expect(dateToChileInput("2027-07-16T03:00:00Z")).toBe("2027-07-15T23:00");
  });

  it("es inversa de chileInputToDate", () => {
    for (const value of ["2026-12-31T23:59", "2027-03-01T00:00", "2027-06-20T18:30", "2027-10-10T12:15"]) {
      expect(dateToChileInput(chileInputToDate(value)!)).toBe(value);
    }
  });
});

describe("formatEventDate", () => {
  it("usa hora de Chile aunque el instante sea del día siguiente en UTC", () => {
    const text = formatEventDate("2027-01-16T02:00:00Z");
    expect(text).toContain("15");
    expect(text).toContain("23:00");
  });
});
