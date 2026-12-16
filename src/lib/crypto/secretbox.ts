import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Cifrado simétrico autenticado (AES-256-GCM) para guardar secretos de terceros,
 * como los tokens OAuth de Mercado Pago. La clave son 32 bytes en base64
 * (`openssl rand -base64 32`) y nunca va en el código.
 *
 * Formato del texto cifrado: v1.<iv>.<etiqueta>.<datos>, cada parte en base64url.
 */
const VERSION = "v1";

function parseKey(keyBase64: string): Buffer {
  const key = Buffer.from(keyBase64, "base64");
  if (key.length !== 32) {
    throw new Error("La clave de cifrado debe tener 32 bytes en base64.");
  }
  return key;
}

export function encryptSecret(plaintext: string, keyBase64: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", parseKey(keyBase64), iv);
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [VERSION, iv, cipher.getAuthTag(), data]
    .map((part) => (typeof part === "string" ? part : part.toString("base64url")))
    .join(".");
}

/** Devuelve el texto original, o lanza si la clave no corresponde o el dato fue alterado. */
export function decryptSecret(ciphertext: string, keyBase64: string): string {
  const [version, iv, tag, data] = ciphertext.split(".");
  if (version !== VERSION || !iv || !tag || data === undefined) {
    throw new Error("Texto cifrado con formato desconocido.");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    parseKey(keyBase64),
    Buffer.from(iv, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}
