import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "./secretbox";

const key = randomBytes(32).toString("base64");

describe("secretbox", () => {
  it("descifra lo que cifra", () => {
    const box = encryptSecret("APP_USR-token-de-prueba ñ", key);
    expect(box).not.toContain("APP_USR");
    expect(decryptSecret(box, key)).toBe("APP_USR-token-de-prueba ñ");
  });

  it("no repite el texto cifrado para el mismo dato", () => {
    expect(encryptSecret("x", key)).not.toBe(encryptSecret("x", key));
  });

  it("rechaza otra clave", () => {
    const other = randomBytes(32).toString("base64");
    expect(() => decryptSecret(encryptSecret("x", key), other)).toThrow();
  });

  it("rechaza un dato alterado", () => {
    const parts = encryptSecret("monto 1000", key).split(".");
    const data = Buffer.from(parts[3], "base64url");
    data[0] ^= 1;
    parts[3] = data.toString("base64url");
    expect(() => decryptSecret(parts.join("."), key)).toThrow();
  });

  it("rechaza claves de largo incorrecto y formatos desconocidos", () => {
    expect(() => encryptSecret("x", "corta")).toThrow(/32 bytes/);
    expect(() => decryptSecret("v0.a.b.c", key)).toThrow(/formato/);
  });
});
