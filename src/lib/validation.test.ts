import { describe, expect, it } from "vitest";
import { parseEmail } from "./validation";

describe("parseEmail", () => {
  it("normaliza correos válidos", () => {
    expect(parseEmail("  Ana@Productora.CL ")).toBe("ana@productora.cl");
  });

  it.each(["", "ana", "ana@", "ana@productora", "a b@c.cl", null, 42])("rechaza %s", (value) => {
    expect(parseEmail(value)).toBeNull();
  });
});
