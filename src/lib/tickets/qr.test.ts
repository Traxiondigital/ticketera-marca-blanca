import { generateKeyPairSync } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { importQrPrivateKey, importQrPublicKey, signTicketQr, verifyTicketQr } from "./qr";

function makeKeys() {
  const pair = generateKeyPairSync("ed25519");
  const pkcs8 = pair.privateKey.export({ type: "pkcs8", format: "der" }).toString("base64");
  // Los últimos 32 bytes del SPKI de Ed25519 son la clave pública cruda.
  const spki = pair.publicKey.export({ type: "spki", format: "der" });
  return { pkcs8, publicRaw: spki.subarray(spki.length - 32).toString("base64url") };
}

const content = {
  ticketId: "0b0e7a52-6f1c-4d55-9c0a-3f2b8a1d4e77",
  eventId: "c4a1f0de-1234-4abc-8def-001122334455",
};

let privateKey: CryptoKey;
let publicKey: CryptoKey;
let code: string;

beforeAll(async () => {
  const keys = makeKeys();
  privateKey = await importQrPrivateKey(keys.pkcs8);
  publicKey = await importQrPublicKey(keys.publicRaw);
  code = await signTicketQr(content, privateKey);
});

describe("QR de entradas", () => {
  it("firma y verifica, devolviendo la entrada y el evento", async () => {
    expect(code).toMatch(/^T1\.[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{86}$/);
    expect(await verifyTicketQr(code, publicKey)).toEqual({ valid: true, ...content });
    expect(await verifyTicketQr(`  ${code}\n`, publicKey)).toMatchObject({ valid: true });
  });

  it("rechaza un código con la entrada o el evento cambiados", async () => {
    const other = await signTicketQr(
      { ...content, ticketId: "11111111-2222-4333-8444-555555555555" },
      privateKey,
    );
    const [prefix, , signature] = code.split(".");
    const forged = `${prefix}.${other.split(".")[1]}.${signature}`;
    expect(await verifyTicketQr(forged, publicKey)).toEqual({
      valid: false,
      reason: "bad_signature",
    });
  });

  it("rechaza una firma hecha con otra clave", async () => {
    const stranger = await importQrPrivateKey(makeKeys().pkcs8);
    const fake = await signTicketQr(content, stranger);
    expect(await verifyTicketQr(fake, publicKey)).toEqual({
      valid: false,
      reason: "bad_signature",
    });
  });

  it("rechaza códigos mal formados", async () => {
    for (const bad of ["", "hola", "T1.abc.def", `T2${code.slice(2)}`, `${code}.x`, code.slice(0, -4), "T1.@@.@@"]) {
      expect(await verifyTicketQr(bad, publicKey)).toEqual({ valid: false, reason: "malformed" });
    }
  });

  it("no firma identificadores que no son UUID", async () => {
    await expect(signTicketQr({ ...content, ticketId: "123" }, privateKey)).rejects.toThrow();
  });
});
