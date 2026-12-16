import { describe, expect, it } from "vitest";
import { readableTextColor } from "./theme";

describe("readableTextColor", () => {
  it("usa texto blanco sobre colores oscuros", () => {
    expect(readableTextColor("#111827")).toBe("#ffffff");
    expect(readableTextColor("#7c3aed")).toBe("#ffffff");
  });

  it("usa texto negro sobre colores claros", () => {
    expect(readableTextColor("#facc15")).toBe("#000000");
    expect(readableTextColor("#FFFFFF")).toBe("#000000");
  });

  it("ante un color inválido devuelve blanco", () => {
    expect(readableTextColor("rojo")).toBe("#ffffff");
  });
});
