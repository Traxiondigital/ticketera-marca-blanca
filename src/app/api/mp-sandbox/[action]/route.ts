/**
 * Banco de pruebas de Mercado Pago (Fase 0.3). Valida en sandbox, con cuentas de prueba,
 * los supuestos del modelo de cobro antes de construir el checkout real:
 * OAuth de la productora, pago con comisión (`marketplace_fee`), webhook firmado y
 * devolución parcial. No usa la base de datos: la conexión de prueba vive cifrada en una
 * cookie. Solo existe si está definida MP_SANDBOX_KEY; se elimina al cerrar la Fase 0.3.
 */
import { randomBytes, timingSafeEqual } from "node:crypto";
import {
  MercadoPagoConfig,
  OAuth,
  Order,
  Payment,
  PaymentRefund,
  Preference,
  User,
} from "mercadopago";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { decryptSecret, encryptSecret } from "@/lib/crypto/secretbox";
import { createPkcePair } from "@/lib/mercadopago/pkce";
import { verifyWebhookSignature } from "@/lib/mercadopago/webhook-signature";

const KEY_COOKIE = "mp_sbx_key";
const CONN_COOKIE = "mp_sbx_conn";
const OAUTH_COOKIE = "mp_sbx_oauth";
// Valor por defecto tomado del SDK oficial (clients/oAuth/getAuthorizationURL).
const DEFAULT_AUTH_URL = "https://auth.mercadopago.com/authorization";

type Connection = {
  access_token: string;
  refresh_token?: string;
  user_id?: number;
  live_mode?: boolean;
  scope?: string;
  expires_in?: number;
  obtained_at: string;
};

type Ctx = { params: Promise<{ action: string }> };

const SECRET_KEYS = /^(access_token|refresh_token|client_secret|public_key|code_verifier)$/i;

/** Copia sin secretos, para mostrar en pantalla y dejar en los logs. */
function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [
        k,
        SECRET_KEYS.test(k) ? "[oculto]" : redact(v),
      ]),
    );
  }
  return value;
}

function log(step: string, data: unknown) {
  console.log(JSON.stringify({ tag: "mp-sandbox", step, data: redact(data) }));
}

function describeError(error: unknown): unknown {
  if (error instanceof Error) return { name: error.name, message: error.message };
  return error;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function page(title: string, body: string, status = 200): NextResponse {
  const html = `<!doctype html><html lang="es-CL"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:760px;margin:24px auto;padding:0 16px;color:#111}
pre{background:#f4f4f5;padding:12px;border-radius:8px;overflow:auto;font-size:12px}
a.btn,button{display:inline-block;background:#111;color:#fff;border:0;border-radius:8px;padding:8px 14px;margin:4px 4px 4px 0;text-decoration:none;font:inherit;cursor:pointer}
input,select{font:inherit;padding:6px 8px;border:1px solid #bbb;border-radius:6px;margin:2px 6px 2px 0;width:120px}
fieldset{border:1px solid #ddd;border-radius:8px;margin:16px 0;padding:12px}legend{font-weight:600}</style></head>
<body><h1>${escapeHtml(title)}</h1>${body}<p><a href="/api/mp-sandbox/home">← Inicio de la prueba</a></p></body></html>`;
  return new NextResponse(html, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

function json(value: unknown): string {
  return `<pre>${escapeHtml(JSON.stringify(redact(value), null, 2))}</pre>`;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}.`);
  return value;
}

function baseUrl(request: NextRequest): string {
  return (process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/$/, "");
}

function redirectUri(request: NextRequest): string {
  return process.env.MP_OAUTH_REDIRECT_URI || `${baseUrl(request)}/api/mp-sandbox/callback`;
}

function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const cookieOptions = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;

async function readConnection(): Promise<Connection | null> {
  const raw = (await cookies()).get(CONN_COOKIE)?.value;
  if (!raw) return null;
  try {
    return JSON.parse(decryptSecret(raw, requireEnv("TOKEN_ENCRYPTION_KEY"))) as Connection;
  } catch {
    return null;
  }
}

async function saveConnection(connection: Connection) {
  (await cookies()).set(
    CONN_COOKIE,
    encryptSecret(JSON.stringify(connection), requireEnv("TOKEN_ENCRYPTION_KEY")),
    { ...cookieOptions, maxAge: 60 * 60 * 24 * 30 },
  );
}

/** Monto CLP entero recibido por query string. */
function clpParam(request: NextRequest, name: string, fallback: number): number {
  const raw = request.nextUrl.searchParams.get(name);
  const value = raw === null || raw === "" ? fallback : Number(raw);
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`"${name}" debe ser un monto entero en CLP.`);
  }
  return value;
}

// ---------------------------------------------------------------------------------------

async function home(request: NextRequest) {
  const connection = await readConnection();
  const pkce = process.env.MP_OAUTH_PKCE === "true";
  const status = connection
    ? `<p>✅ Productora de prueba conectada.</p>${json({ ...connection })}`
    : "<p>⚠️ Aún no hay una productora de prueba conectada.</p>";
  return page(
    "Prueba de Mercado Pago (sandbox)",
    `<p>URL de redirección que debe estar registrada en la aplicación: <code>${escapeHtml(redirectUri(request))}</code><br>
URL del webhook: <code>${escapeHtml(baseUrl(request))}/api/mp-sandbox/webhook</code><br>PKCE: ${pkce ? "sí" : "no"}</p>
${status}
<fieldset><legend>1. Conectar productora (OAuth)</legend>
<p>Antes, inicia sesión en Mercado Pago con la cuenta de prueba que hace de productora.</p>
<a class="btn" href="/api/mp-sandbox/connect">Conectar Mercado Pago</a>
<a class="btn" href="/api/mp-sandbox/whoami">Ver cuenta conectada</a>
<a class="btn" href="/api/mp-sandbox/refresh">Renovar token</a></fieldset>
<fieldset><legend>2. Crear un pago con comisión</legend>
<form action="/api/mp-sandbox/pay" method="get">
Monto <input name="amount" value="10000" inputmode="numeric">
Comisión <input name="fee" value="476" inputmode="numeric">
API <select name="api"><option value="orders">Orders</option><option value="preferences">Preferencias</option></select>
<button>Ir a pagar</button></form>
<p>Paga con la cuenta compradora de prueba. Repite la prueba con tarjeta de prueba y con dinero en cuenta.</p></fieldset>
<fieldset><legend>3. Consultar y devolver</legend>
<form action="/api/mp-sandbox/lookup" method="get">
Id <input name="id" style="width:260px" placeholder="id de order o de pago">
<select name="kind"><option value="order">Order</option><option value="payment">Pago</option></select>
<button>Consultar</button></form></fieldset>`,
  );
}

async function connect(request: NextRequest) {
  const state = randomBytes(24).toString("base64url");
  const pkce = process.env.MP_OAUTH_PKCE === "true" ? createPkcePair() : null;
  const url = new URL(process.env.MP_OAUTH_AUTHORIZATION_URL || DEFAULT_AUTH_URL);
  url.searchParams.set("client_id", requireEnv("MP_CLIENT_ID"));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("platform_id", "mp");
  url.searchParams.set("state", state);
  url.searchParams.set("redirect_uri", redirectUri(request));
  if (pkce) {
    url.searchParams.set("code_challenge", pkce.challenge);
    url.searchParams.set("code_challenge_method", "S256");
  }
  (await cookies()).set(
    OAUTH_COOKIE,
    encryptSecret(
      JSON.stringify({ state, verifier: pkce?.verifier ?? null }),
      requireEnv("TOKEN_ENCRYPTION_KEY"),
    ),
    { ...cookieOptions, maxAge: 600 },
  );
  log("oauth.start", { authorization_host: url.host, pkce: Boolean(pkce) });
  return NextResponse.redirect(url);
}

async function callback(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const jar = await cookies();
  const raw = jar.get(OAUTH_COOKIE)?.value;
  jar.delete(OAUTH_COOKIE);
  const code = params.get("code");
  if (!raw || !code) {
    log("oauth.callback.invalid", { query: Object.fromEntries(params), had_cookie: Boolean(raw) });
    return page("No se pudo conectar", json(Object.fromEntries(params)), 400);
  }
  const saved = JSON.parse(decryptSecret(raw, requireEnv("TOKEN_ENCRYPTION_KEY"))) as {
    state: string;
    verifier: string | null;
  };
  if (!sameSecret(saved.state, params.get("state") ?? "")) {
    log("oauth.callback.state_mismatch", {});
    return page("No se pudo conectar", "<p>El parámetro state no coincide.</p>", 400);
  }

  const marketplace = new MercadoPagoConfig({ accessToken: requireEnv("MP_ACCESS_TOKEN") });
  const body = {
    client_id: requireEnv("MP_CLIENT_ID"),
    client_secret: requireEnv("MP_CLIENT_SECRET"),
    code,
    redirect_uri: redirectUri(request),
    ...(saved.verifier ? { code_verifier: saved.verifier } : {}),
  };
  const token = await new OAuth(marketplace).create({ body });
  if (!token.access_token) throw new Error("Mercado Pago no devolvió un access token.");

  const connection: Connection = {
    access_token: token.access_token,
    refresh_token: token.refresh_token,
    user_id: token.user_id,
    live_mode: token.live_mode,
    scope: token.scope,
    expires_in: token.expires_in,
    obtained_at: new Date().toISOString(),
  };
  await saveConnection(connection);
  log("oauth.connected", {
    ...connection,
    has_refresh_token: Boolean(token.refresh_token),
    token_prefix: token.access_token.slice(0, 8),
  });
  return NextResponse.redirect(`${baseUrl(request)}/api/mp-sandbox/home`);
}

async function sellerClient(): Promise<{ client: MercadoPagoConfig; connection: Connection }> {
  const connection = await readConnection();
  if (!connection) throw new Error("Primero conecta la productora de prueba.");
  return { client: new MercadoPagoConfig({ accessToken: connection.access_token }), connection };
}

async function whoami() {
  const { client } = await sellerClient();
  const user = await new User(client).get();
  const summary = {
    id: user.id,
    nickname: user.nickname,
    site_id: user.site_id,
    country_id: user.country_id,
    email: user.email,
  };
  log("whoami", summary);
  return page("Cuenta conectada", json(summary));
}

async function refresh() {
  const { connection } = await sellerClient();
  if (!connection.refresh_token) throw new Error("La conexión no tiene refresh token.");
  const marketplace = new MercadoPagoConfig({ accessToken: requireEnv("MP_ACCESS_TOKEN") });
  const token = await new OAuth(marketplace).refresh({
    body: {
      client_id: requireEnv("MP_CLIENT_ID"),
      client_secret: requireEnv("MP_CLIENT_SECRET"),
      refresh_token: connection.refresh_token,
    },
  });
  if (!token.access_token) throw new Error("Mercado Pago no devolvió un access token.");
  const result = {
    access_token_changed: token.access_token !== connection.access_token,
    refresh_token_changed: token.refresh_token !== connection.refresh_token,
    expires_in: token.expires_in,
    scope: token.scope,
    live_mode: token.live_mode,
  };
  await saveConnection({
    ...connection,
    access_token: token.access_token,
    refresh_token: token.refresh_token ?? connection.refresh_token,
    expires_in: token.expires_in,
    scope: token.scope,
    obtained_at: new Date().toISOString(),
  });
  log("oauth.refreshed", result);
  return page("Token renovado", json(result));
}

async function pay(request: NextRequest) {
  const { client } = await sellerClient();
  const amount = clpParam(request, "amount", 10000);
  const fee = clpParam(request, "fee", 476);
  const api = request.nextUrl.searchParams.get("api") === "preferences" ? "preferences" : "orders";
  const reference = `sbx-${Date.now()}`;
  const back = `${baseUrl(request)}/api/mp-sandbox/return?api=${api}&ref=${reference}`;

  if (api === "preferences") {
    const preference = await new Preference(client).create({
      body: {
        items: [
          { id: "entrada", title: "Entrada de prueba", quantity: 1, unit_price: amount, currency_id: "CLP" },
        ],
        marketplace_fee: fee,
        external_reference: reference,
        back_urls: { success: back, pending: back, failure: back },
        auto_return: "approved",
        notification_url: `${baseUrl(request)}/api/mp-sandbox/webhook?source=preference`,
      },
    });
    log("preference.created", preference);
    if (!preference.init_point) throw new Error("La preferencia no trae init_point.");
    return NextResponse.redirect(preference.init_point);
  }

  // CLP no tiene decimales y Orders pide los montos como texto: probamos sin decimales y,
  // si la API lo rechaza, con dos decimales. El resultado queda en el log.
  const attempts: unknown[] = [];
  for (const format of ["integer", "two_decimals"] as const) {
    const text = (n: number) => (format === "integer" ? String(n) : n.toFixed(2));
    try {
      const order = await new Order(client).create({
        body: {
          type: "online",
          processing_mode: "manual",
          total_amount: text(amount),
          external_reference: reference,
          description: "Entrada de prueba",
          items: [
            { external_code: "entrada", title: "Entrada de prueba", quantity: 1, unit_price: text(amount) },
          ],
          marketplace_fee: text(fee),
          config: {
            online: { success_url: back, failure_url: back, pending_url: back, auto_return: "approved" },
          },
        },
        requestOptions: { idempotencyKey: `${reference}-${format}` },
      });
      log("order.created", { amount_format: format, order });
      if (!order.checkout_url) throw new Error("La order no trae checkout_url.");
      (await cookies()).set("mp_sbx_last", String(order.id), { ...cookieOptions, maxAge: 86400 });
      return NextResponse.redirect(order.checkout_url);
    } catch (error) {
      attempts.push({ amount_format: format, error: describeError(error) });
    }
  }
  log("order.create_failed", attempts);
  return page("Mercado Pago rechazó la order", json(attempts), 502);
}

async function fetchOrder(client: MercadoPagoConfig, id: string) {
  const order = await new Order(client).get({ id });
  const paymentIds = (order.transactions?.payments ?? []).map((p) => p.id).filter(Boolean);
  return { order, paymentIds };
}

function refundForm(kind: "order" | "payment", id: string, transaction?: string) {
  return `<form action="/api/mp-sandbox/refund" method="get">
<input type="hidden" name="kind" value="${kind}"><input type="hidden" name="id" value="${escapeHtml(id)}">
${transaction ? `<input type="hidden" name="tx" value="${escapeHtml(transaction)}">` : ""}
Devolver <input name="amount" value="3000" inputmode="numeric"> <button>Devolución parcial</button></form>`;
}

async function lookup(request: NextRequest, idOverride?: string, kindOverride?: string) {
  const { client } = await sellerClient();
  const id = idOverride ?? request.nextUrl.searchParams.get("id") ?? "";
  const kind = kindOverride ?? request.nextUrl.searchParams.get("kind") ?? "order";
  if (!id) throw new Error("Falta el id.");
  if (kind === "payment") {
    const payment = await new Payment(client).get({ id });
    log("payment.fetched", payment);
    return page(`Pago ${id}`, refundForm("payment", id) + json(payment));
  }
  const { order, paymentIds } = await fetchOrder(client, id);
  log("order.fetched", order);
  return page(`Order ${id}`, refundForm("order", id, paymentIds[0]) + json(order));
}

async function paymentReturn(request: NextRequest) {
  const query = Object.fromEntries(request.nextUrl.searchParams);
  log("return", query);
  const last = (await cookies()).get("mp_sbx_last")?.value;
  const links = [
    query.payment_id
      ? `<a class="btn" href="/api/mp-sandbox/lookup?kind=payment&id=${encodeURIComponent(query.payment_id)}">Ver pago ${escapeHtml(query.payment_id)}</a>`
      : "",
    query.api === "orders" && last
      ? `<a class="btn" href="/api/mp-sandbox/lookup?kind=order&id=${encodeURIComponent(last)}">Ver order ${escapeHtml(last)}</a>`
      : "",
  ].join("");
  return page("Volviste desde Mercado Pago", `<p>Parámetros recibidos:</p>${json(query)}${links}`);
}

async function refund(request: NextRequest) {
  const { client } = await sellerClient();
  const params = request.nextUrl.searchParams;
  const id = params.get("id") ?? "";
  const kind = params.get("kind") ?? "order";
  const amount = clpParam(request, "amount", 3000);
  const idempotencyKey = `refund-${id}-${amount}-${Date.now()}`;
  let result: unknown;
  if (kind === "payment") {
    result = await new PaymentRefund(client).create({
      payment_id: id,
      body: { amount },
      requestOptions: { idempotencyKey },
    });
  } else {
    const attempts: unknown[] = [];
    for (const text of [String(amount), amount.toFixed(2)]) {
      try {
        result = await new Order(client).refund({
          id,
          body: { transactions: [{ id: params.get("tx") ?? undefined, amount: text }] },
          requestOptions: { idempotencyKey: `${idempotencyKey}-${text}` },
        });
        break;
      } catch (error) {
        attempts.push({ amount: text, error: describeError(error) });
      }
    }
    if (!result) {
      log("refund.failed", attempts);
      return page("Mercado Pago rechazó la devolución", json(attempts), 502);
    }
  }
  log("refund.created", { kind, id, amount, result });
  return page(
    "Devolución creada",
    `${json(result)}<a class="btn" href="/api/mp-sandbox/lookup?kind=${kind}&id=${encodeURIComponent(id)}">Volver a consultar</a>`,
  );
}

/** Recibe las notificaciones de Mercado Pago. Siempre responde 200 y deja el detalle en el log. */
async function webhook(request: NextRequest) {
  const query = Object.fromEntries(request.nextUrl.searchParams);
  const text = await request.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    // Se registra tal cual.
  }
  const secret = process.env.MP_WEBHOOK_SECRET;
  const signature = secret
    ? verifyWebhookSignature({
        xSignature: request.headers.get("x-signature"),
        xRequestId: request.headers.get("x-request-id"),
        dataId: request.nextUrl.searchParams.get("data.id"),
        secret,
      })
    : { valid: false, reason: "MP_WEBHOOK_SECRET no definido" };
  log("webhook", {
    query,
    body,
    signature,
    has_x_signature: request.headers.has("x-signature"),
    has_x_request_id: request.headers.has("x-request-id"),
    user_agent: request.headers.get("user-agent"),
  });
  return NextResponse.json({ received: true });
}

// ---------------------------------------------------------------------------------------

async function authorize(request: NextRequest): Promise<NextResponse | null> {
  const key = process.env.MP_SANDBOX_KEY;
  if (!key) return new NextResponse(null, { status: 404 });
  const jar = await cookies();
  const offered = request.nextUrl.searchParams.get("k");
  if (offered && sameSecret(offered, key)) {
    jar.set(KEY_COOKIE, key, { ...cookieOptions, maxAge: 60 * 60 * 24 * 30 });
    return null;
  }
  if (sameSecret(jar.get(KEY_COOKIE)?.value ?? "", key)) return null;
  return new NextResponse(null, { status: 404 });
}

const actions: Record<string, (request: NextRequest) => Promise<NextResponse>> = {
  home,
  connect,
  callback,
  whoami,
  refresh,
  pay,
  lookup,
  return: paymentReturn,
  refund,
};

export async function GET(request: NextRequest, { params }: Ctx) {
  const { action } = await params;
  const handler = actions[action];
  if (!handler) return new NextResponse(null, { status: 404 });
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    return await handler(request);
  } catch (error) {
    log(`${action}.error`, describeError(error));
    return page("Algo falló", json(describeError(error)), 500);
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const { action } = await params;
  if (action !== "webhook" || !process.env.MP_SANDBOX_KEY) {
    return new NextResponse(null, { status: 404 });
  }
  return webhook(request);
}
