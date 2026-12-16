# Mercado Pago: lo verificado y la prueba en sandbox (Fase 0.3)

Regla del proyecto: nada de Mercado Pago se asume de memoria. Cada afirmación de este
documento indica de dónde salió. Lo marcado **por confirmar** se resuelve con la prueba
de sandbox descrita al final, y su resultado se anota aquí.

## Decisión: Checkout Pro sobre la API de Orders

El panel de Mercado Pago ofrece dos "tipos de API" para Checkout Pro y avisa que la API
de Preferencias "será descontinuada pronto". Se construye sobre **Orders**
(`POST /v1/orders`), con la API de Preferencias solo como comparación en la prueba.

| Afirmación | Fuente |
|---|---|
| `POST /v1/orders` acepta `marketplace_fee` (texto decimal, ≤ `total_amount`) | SDK oficial `mercadopago` 3.7.0, `clients/order/create/types.d.ts` |
| Checkout Pro con Orders: `type: "online"`, `processing_mode: "manual"`, respuesta con `checkout_url`; retorno en `config.online.success_url` + `auto_return` | SDK oficial (tipos) y ejemplo público `goncy/next-mercadopago` (marketplace migrado a Orders, nov. 2026) |
| Los montos de Orders van como texto | SDK oficial (tipos) |
| Devolución de una order: `POST /v1/orders/{id}/refund` con `transactions: [{ id, amount }]` | SDK oficial, `clients/order/refund` |
| Autorización OAuth en `https://auth.mercadopago.com/authorization` con `client_id`, `response_type=code`, `platform_id=mp`, `state`, `redirect_uri` | SDK oficial, `clients/oAuth/getAuthorizationURL` |
| Canje y renovación en `POST /oauth/token`; la respuesta trae `access_token`, `refresh_token`, `user_id`, `live_mode`, `expires_in`, `scope` | SDK oficial, `clients/oAuth` |
| Con PKCE activado en la aplicación, `code_challenge` y `code_challenge_method` pasan a ser obligatorios; método recomendado S256 | Guía oficial de OAuth (leída vía buscador) |
| La renovación solo funciona si el token tiene el permiso `offline_access`; cada renovación entrega un refresh token nuevo | Guía oficial de OAuth (leída vía buscador) |
| Firma del webhook: HMAC-SHA256 de `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` con la clave de la aplicación; cabecera `x-signature: ts=...,v1=...` | SDK oficial, `utils/webhook` (`WebhookSignatureValidator`) |
| Evento de webhook para Checkout Pro con Orders: "Order (Mercado Pago)" | Ejemplo público `goncy/next-mercadopago` |
| La guía de Split 1:1 solo documenta `marketplace_fee` sobre preferencias y `application_fee` sobre pagos | Guía oficial de Split de Pagos (leída vía buscador) |

No se pudo leer directamente el sitio de documentación de Mercado Pago desde el entorno
de desarrollo (host bloqueado); las guías se consultaron a través de un buscador.

## Por confirmar en sandbox

1. **Comisión en Orders para Chile.** Que `marketplace_fee` se descuente de verdad y
   llegue a la cuenta del marketplace (hay reportes públicos contradictorios).
2. **Pago con tarjeta.** El ejemplo público citado anota que, con `marketplace_fee`,
   pagar como invitado con tarjeta de prueba fallaba ("No pudimos procesar tu pago") y
   que con sesión iniciada y dinero en cuenta se aprobaba. Hay que probar: tarjeta con
   sesión, tarjeta como invitado y dinero en cuenta. **Si la tarjeta no funciona, el
   modelo de cobro se replantea antes de seguir.**
3. **Formato de montos en CLP** para Orders: `"10000"` o `"10000.00"`.
4. **Webhook**: a qué aplicación llega la notificación de un pago creado con el token de
   la productora, si la firma valida con nuestra clave y si el `data.id` se firma tal
   cual o en minúsculas.
5. **Devolución parcial**: que funcione y cómo se reparte entre productora y comisión.
6. **Renovación del token**: que el refresh token rote.

## Cómo está armada la prueba

Rutas en `/api/mp-sandbox/*` (`src/app/api/mp-sandbox/[action]/route.ts`). Solo existen
si está definida `MP_SANDBOX_KEY`, y se entra con `/api/mp-sandbox/home?k=<clave>`. No
usan la base de datos: la conexión de la productora de prueba se guarda cifrada en una
cookie. Cada paso escribe una línea `mp-sandbox` en los logs del servidor, sin tokens.

Cuentas (todas de prueba, de Chile):

- **Marketplace**: la cuenta vendedora de prueba que Mercado Pago creó junto con las
  credenciales de prueba. Es la dueña de la aplicación de sandbox. Con una aplicación
  cuya dueña es una cuenta de prueba, todo el dinero es ficticio aunque sus credenciales
  digan "de producción" (fuente: ejemplo público citado).
- **Productora**: una segunda cuenta de prueba de tipo vendedor.
- **Compradora**: la cuenta compradora de prueba.

Variables de entorno de la prueba: `MP_CLIENT_ID`, `MP_CLIENT_SECRET`, `MP_ACCESS_TOKEN`,
`MP_WEBHOOK_SECRET`, `MP_OAUTH_PKCE`, `TOKEN_ENCRYPTION_KEY`, `MP_SANDBOX_KEY` y
`NEXT_PUBLIC_APP_URL`.

## Resultados

Pendiente: se completa al ejecutar la prueba.
