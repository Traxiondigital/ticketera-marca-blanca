import { InvalidWebhookSignatureError, WebhookSignatureValidator } from "mercadopago";

export type WebhookSignatureResult =
  | { valid: true; dataIdUsed: string | undefined }
  | { valid: false; reason: string };

type Input = {
  xSignature: string | null;
  xRequestId: string | null;
  /** `data.id` tal como llega en la query string de la notificación. */
  dataId: string | null;
  secret: string;
  /** Si se indica, rechaza notificaciones más antiguas que esta cantidad de segundos. */
  toleranceSeconds?: number;
  now?: () => number;
};

/**
 * Verifica la cabecera `x-signature` de un webhook con el validador del SDK oficial
 * (no reimplementamos la plantilla de la firma). Prueba el `data.id` tal como llega y,
 * si es alfanumérico, también en minúsculas: qué variante firma Mercado Pago para los
 * ids de Orders se confirma en la prueba de sandbox (docs/mercadopago.md).
 */
export function verifyWebhookSignature(input: Input): WebhookSignatureResult {
  const candidates = [input.dataId ?? undefined];
  const lower = input.dataId?.toLowerCase();
  if (lower && lower !== input.dataId) candidates.push(lower);

  let reason = "SignatureMismatch";
  for (const dataId of candidates) {
    try {
      WebhookSignatureValidator.validate({
        xSignature: input.xSignature ?? undefined,
        xRequestId: input.xRequestId ?? undefined,
        dataId,
        secret: input.secret,
        toleranceSeconds: input.toleranceSeconds,
        now: input.now,
      });
      return { valid: true, dataIdUsed: dataId };
    } catch (error) {
      if (!(error instanceof InvalidWebhookSignatureError)) throw error;
      reason = error.reason;
    }
  }
  return { valid: false, reason };
}
