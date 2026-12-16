import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyWebhookSignature } from "./webhook-signature";

const secret = "clave-de-prueba";
const ts = "1765843200";

// Manifiesto según el SDK oficial: id:<data.id>;request-id:<x-request-id>;ts:<ts>;
function sign(dataId: string, requestId: string, key = secret) {
  const v1 = createHmac("sha256", key)
    .update(`id:${dataId};request-id:${requestId};ts:${ts};`)
    .digest("hex");
  return `ts=${ts},v1=${v1}`;
}

describe("verifyWebhookSignature", () => {
  it("acepta una firma válida", () => {
    const result = verifyWebhookSignature({
      xSignature: sign("123456", "req-1"),
      xRequestId: "req-1",
      dataId: "123456",
      secret,
    });
    expect(result).toEqual({ valid: true, dataIdUsed: "123456" });
  });

  it("acepta un id alfanumérico firmado en minúsculas", () => {
    const result = verifyWebhookSignature({
      xSignature: sign("ord01abc", "req-1"),
      xRequestId: "req-1",
      dataId: "ORD01ABC",
      secret,
    });
    expect(result).toEqual({ valid: true, dataIdUsed: "ord01abc" });
  });

  it("rechaza si cambia el id, el request-id o la clave", () => {
    const xSignature = sign("123456", "req-1");
    expect(
      verifyWebhookSignature({ xSignature, xRequestId: "req-1", dataId: "999", secret }).valid,
    ).toBe(false);
    expect(
      verifyWebhookSignature({ xSignature, xRequestId: "req-2", dataId: "123456", secret }).valid,
    ).toBe(false);
    expect(
      verifyWebhookSignature({
        xSignature: sign("123456", "req-1", "otra-clave"),
        xRequestId: "req-1",
        dataId: "123456",
        secret,
      }),
    ).toEqual({ valid: false, reason: "SignatureMismatch" });
  });

  it("rechaza si falta la firma o viene mal formada", () => {
    expect(
      verifyWebhookSignature({ xSignature: null, xRequestId: "r", dataId: "1", secret }),
    ).toEqual({ valid: false, reason: "MissingSignatureHeader" });
    expect(
      verifyWebhookSignature({ xSignature: "basura", xRequestId: "r", dataId: "1", secret }),
    ).toEqual({ valid: false, reason: "MalformedSignatureHeader" });
    expect(
      verifyWebhookSignature({ xSignature: `ts=${ts}`, xRequestId: "r", dataId: "1", secret }),
    ).toEqual({ valid: false, reason: "MissingHash" });
  });

  it("rechaza notificaciones fuera de la ventana de tiempo", () => {
    const base = {
      xSignature: sign("1", "r"),
      xRequestId: "r",
      dataId: "1",
      secret,
      toleranceSeconds: 300,
    };
    expect(verifyWebhookSignature({ ...base, now: () => Number(ts) * 1000 + 60_000 }).valid).toBe(
      true,
    );
    expect(verifyWebhookSignature({ ...base, now: () => Number(ts) * 1000 + 600_000 })).toEqual({
      valid: false,
      reason: "TimestampOutOfTolerance",
    });
  });
});
