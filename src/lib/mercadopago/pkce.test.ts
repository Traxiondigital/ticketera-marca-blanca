import { describe, expect, it } from "vitest";
import { codeChallengeFor, createPkcePair } from "./pkce";

describe("pkce", () => {
  it("calcula el challenge S256 del ejemplo del RFC 7636", () => {
    expect(codeChallengeFor("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });

  it("genera verificadores distintos y de largo válido", () => {
    const a = createPkcePair();
    const b = createPkcePair();
    expect(a.verifier).not.toBe(b.verifier);
    expect(a.verifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
    expect(a.challenge).toBe(codeChallengeFor(a.verifier));
  });
});
