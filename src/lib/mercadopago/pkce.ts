import { createHash, randomBytes } from "node:crypto";

/** Par PKCE (RFC 7636) con método S256 para el flujo OAuth de Mercado Pago. */
export function codeChallengeFor(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function createPkcePair(): { verifier: string; challenge: string } {
  // 48 bytes → 64 caracteres base64url, dentro del rango 43–128 que exige el estándar.
  const verifier = randomBytes(48).toString("base64url");
  return { verifier, challenge: codeChallengeFor(verifier) };
}
