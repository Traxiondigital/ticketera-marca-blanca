/**
 * Código QR firmado de una entrada.
 *
 * Se firma con Ed25519: el servidor firma con la clave privada y el escáner de puerta
 * verifica con la clave pública, que puede guardarse en el dispositivo sin riesgo. Así la
 * verificación funciona sin señal y un dispositivo perdido no permite falsificar entradas.
 * Que la firma sea válida solo prueba que la entrada es auténtica: si ya fue usada,
 * anulada o devuelta lo decide el registro de accesos.
 *
 * Formato: T1.<carga>.<firma> en base64url. La carga son 32 bytes: id de la entrada e id
 * del evento (dos UUID), para rechazar sin conexión entradas de otro evento.
 * Usa Web Crypto, así el mismo código corre en el servidor y en el navegador.
 */
const PREFIX = "T1";
const ALGORITHM = "Ed25519";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type QrContent = { ticketId: string; eventId: string };

export type QrVerification =
  | ({ valid: true } & QrContent)
  | { valid: false; reason: "malformed" | "bad_signature" };

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  try {
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function uuidToBytes(uuid: string): Uint8Array {
  if (!UUID.test(uuid)) throw new Error("Identificador inválido.");
  const hex = uuid.replace(/-/g, "");
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

function bytesToUuid(bytes: Uint8Array): string {
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Clave privada en PKCS#8 DER, base64 (`openssl genpkey -algorithm ed25519 -outform DER | base64 -w0`). */
export async function importQrPrivateKey(pkcs8Base64: string): Promise<CryptoKey> {
  const der = Uint8Array.from(atob(pkcs8Base64), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey("pkcs8", der, ALGORITHM, false, ["sign"]);
}

/** Clave pública cruda de 32 bytes, en base64url. Es la que recibe el escáner. */
export async function importQrPublicKey(rawBase64Url: string): Promise<CryptoKey> {
  const raw = fromBase64Url(rawBase64Url);
  if (!raw || raw.length !== 32) throw new Error("Clave pública inválida.");
  return crypto.subtle.importKey("raw", raw, ALGORITHM, true, ["verify"]);
}

export async function signTicketQr(content: QrContent, privateKey: CryptoKey): Promise<string> {
  const payload = new Uint8Array(32);
  payload.set(uuidToBytes(content.ticketId), 0);
  payload.set(uuidToBytes(content.eventId), 16);
  const signature = new Uint8Array(await crypto.subtle.sign(ALGORITHM, privateKey, payload));
  return `${PREFIX}.${toBase64Url(payload)}.${toBase64Url(signature)}`;
}

export async function verifyTicketQr(code: string, publicKey: CryptoKey): Promise<QrVerification> {
  const [prefix, payloadText, signatureText, ...rest] = code.trim().split(".");
  const payload = payloadText ? fromBase64Url(payloadText) : null;
  const signature = signatureText ? fromBase64Url(signatureText) : null;
  if (prefix !== PREFIX || rest.length > 0 || payload?.length !== 32 || signature?.length !== 64) {
    return { valid: false, reason: "malformed" };
  }
  if (!(await crypto.subtle.verify(ALGORITHM, publicKey, signature, payload))) {
    return { valid: false, reason: "bad_signature" };
  }
  return {
    valid: true,
    ticketId: bytesToUuid(payload.subarray(0, 16)),
    eventId: bytesToUuid(payload.subarray(16)),
  };
}
