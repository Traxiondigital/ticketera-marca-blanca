import { describe, expect, it } from "vitest";
import { slugify } from "./slug";

describe("slugify", () => {
  it.each([
    ["Año Nuevo 2027 ¡Fiesta!", "ano-nuevo-2027-fiesta"],
    ["  Noche   de   Reggaetón  ", "noche-de-reggaeton"],
    ["Halloween @ Club Ñandú", "halloween-club-nandu"],
    ["¡¡¡", "evento"],
    ["", "evento"],
  ])("%s → %s", (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });

  it("respeta el largo máximo sin terminar en guion", () => {
    expect(slugify("uno dos tres cuatro", 8)).toBe("uno-dos");
  });
});
