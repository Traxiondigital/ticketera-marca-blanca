@AGENTS.md

# Plataforma de entradas marca blanca

Ticketera marca blanca para productoras de fiestas y discotecas en Chile. Cada productora
(tenant) vende con su marca y cobra directo en su cuenta de Mercado Pago; la plataforma gana
una comisión por venta (`marketplace_fee`). El MVP cubre solo eventos.

## Comandos

- `npm run dev` — servidor local
- `npm run lint` · `npm run typecheck` · `npm run test` — deben pasar antes de cada commit
- `npm run build` — build de producción
- `npm run db:start` · `npm run db:test` — base de datos local (requiere Docker) y pruebas pgTAP
- `npm run db:reset` — recrea la base local aplicando todas las migraciones

## Reglas que no se rompen

- **Nombre de la plataforma**: solo en `src/config/brand.ts` (`PLATFORM_NAME`). Nunca escribirlo
  a mano en otro archivo; hay un test que lo verifica.
- **Dinero**: CLP como enteros, siempre. Pasar por `assertClp` (`src/lib/clp.ts`) en los bordes.
  Nada de decimales ni `float` en montos, tampoco en la base de datos.
- **Secretos**: ninguno en el código ni en el repositorio (el repositorio es público).
  Solo en variables de entorno; cada variable nueva se documenta en `.env.example` sin valor.
- **Tokens de Mercado Pago**: se guardan cifrados; nunca se registran en logs ni se envían al navegador.
- **Mercado Pago**: no asumir parámetros de memoria. Cada campo o endpoint se verifica contra la
  documentación oficial o el SDK oficial antes de usarlo, y lo verificado se anota en `docs/mercadopago.md`.
- **Zona horaria**: `America/Santiago` (`src/config/locale.ts`). Guardar en UTC, mostrar en hora de Chile.
- **Idioma**: interfaz en español de Chile; código (identificadores) en inglés.
- **Tests obligatorios** para pagos, webhooks y QR.
- **Un commit por paso** del plan, con lint, tipos y tests en verde.
- **No sobre-diseñar**: el MVP es solo eventos. El modelo usa "ítems vendibles" (`sellables`) para
  poder reutilizarse después, pero no se construye nada de otros rubros.

## Acceso y permisos

- Staff y superadmin entran en `/login` con un enlace al correo (Supabase Auth, sin contraseñas).
  El comprador nunca tiene cuenta.
- Roles por productora: `owner`, `admin`, `staff`. Las invitaciones se aceptan solas al iniciar
  sesión con el correo invitado (`accept_pending_invitations`, llamada desde `/auth/callback`).
- **La base de datos es la que autoriza** (RLS y funciones `security definer`). Las acciones de
  servidor validan la forma de los datos, pero nunca son la única barrera.
- Usar siempre `requireUser`, `requireTenantAccess(slug)` o `requirePlatformAdmin` de `src/lib/auth.ts`.
- La comisión (`fee_bps`) y el estado de una productora solo cambian por las funciones `admin_*`,
  que dejan registro en `audit_log`.
- Primer superadmin en producción: después de que la persona inicie sesión una vez, ejecutar en el
  SQL de Supabase `insert into platform_admins (user_id) select id from auth.users where email = '<correo>';`
- Tras cambiar el esquema: `npm run db:types` para regenerar `src/lib/supabase/database.types.ts`.

## Enrutamiento por host

- `src/proxy.ts` decide por host (`src/lib/tenancy/host.ts`): el dominio raíz es la plataforma
  (panel, superadmin, login, con sesión); un subdominio o dominio propio es una productora y se
  reescribe a `/t/<clave>/...` (sin sesión: el comprador es invitado).
- La marca de la productora se resuelve con `resolveTenantBrand` (caché de minutos, RPC `resolve_tenant`).
- Next.js 16 con Cache Components: todo lo que lea cookies, host o `params` va detrás de `<Suspense>`.
  Una productora inexistente muestra la página de "no encontrada" pero responde 200 (se transmite
  después del cascarón); pendiente de revisar en la Fase 8 si se quiere un 404 real.
- En local: `http://localhost:3000` es la plataforma y `http://demo.localhost:3000` la productora de ejemplo.

## Base de datos

- Migraciones en `supabase/migrations/` (crear con `npx supabase migration new <nombre>`); nunca editar una ya aplicada.
- Pruebas pgTAP en `supabase/tests/`. Cada política RLS lleva su prueba de aislamiento entre dos tenants.
- Funciones internas en el esquema `private` (no expuesto por la API), con `set search_path = ''`.
- `supabase/seed.sql` carga datos de ejemplo solo en local (superadmin `superadmin@local.test`, productora `demo`).
- Las funciones nuevas no son ejecutables por `anon` ni `authenticated` salvo que se otorgue a propósito.

## Eventos y catálogo

- `events` → `sellables` (entrada `ticket` o mesa `table`) → `price_tiers` (etapas de preventa).
  Todas llevan `tenant_id` y claves foráneas compuestas para que nada cruce productoras.
- Una mesa se vende completa: `units_per_purchase` es su capacidad y la cantidad de QR que emite.
- **Regla de precio** (la implementa el checkout en la Fase 4): rige la primera etapa, por
  `sort_order`, que esté dentro de su ventana y tenga cupo; si no hay, el precio normal.
- Público: solo eventos `published` de productoras activas, con sus ítems activos.
  Dueño y administrador editan; el staff es de solo lectura.
- Flyers: bucket público `flyers`, ruta `<tenant_id>/<event_id>/<archivo>`, máx. 4 MB (JPG, PNG, WebP).
- Fechas: usar `src/lib/datetime.ts` (entrada y salida en hora de Chile, guardado en UTC).
- Formularios: usar `ActionForm`, que conserva lo escrito cuando la acción devuelve un error.
- Supabase CLI: `supabase migration new` se queda esperando entrada en entornos sin terminal;
  crear el archivo de migración a mano con prefijo de fecha `YYYYMMDDHHMMSS_`.

## Venta

- **El dinero se calcula en la base de datos** (`reserve_order`, `private.platform_fee`). La interfaz
  usa `src/lib/pricing.ts` solo para mostrar el total mientras se elige; ambos comparten casos de
  prueba (`src/lib/pricing.test.ts` y `supabase/tests/04_orders.test.sql`). Si cambias uno, cambia el otro.
- Comisión = subtotal × `fee_bps` × 1,19 (IVA), redondeada al peso. Con `pass_through` el comprador
  la paga como "Cargo por servicio"; con `absorb` paga solo el subtotal. En ambos casos
  `orders.platform_fee` es lo que irá como `marketplace_fee`.
- `reserve_order` bloquea los ítems (`for update`, siempre en el mismo orden) y aparta stock por
  15 minutos. Una orden ocupa stock si está pagada, o pendiente y sin vencer; no hace falta un
  proceso que libere reservas vencidas.
- Una etapa de preventa rige mientras le quede al menos una unidad: su cupo puede excederse como
  máximo por una compra, a cambio de que el precio mostrado sea siempre el cobrado.
- La venta cierra al terminar el evento (o 6 horas después del inicio si no tiene término).
- Errores de negocio con códigos propios: `TK001` sin stock, `TK002` cambió el precio,
  `TK003` datos inválidos, `TK004` venta cerrada.
- Sitio público (host de la productora): `/` eventos, `/e/<slug>` evento y compra, `/orden/<id>` resumen.
  Las órdenes no son legibles por la API; el resumen sale de `get_order_summary` con el id (aleatorio).
- `tests/db/` tiene pruebas con conexiones en paralelo (sobreventa); corren con `npm run db:test`.
- Pendiente (Fase 8): límite de reservas por IP o correo para que nadie acapare stock sin pagar.

## Decisiones tomadas

| Decisión | Detalle |
|---|---|
| Stack | Next.js (App Router) + TypeScript + Tailwind en Vercel; Supabase con RLS; Resend para correo; Vitest para tests |
| Cobro | Split de Pagos 1:1 de Mercado Pago: OAuth por productora y Checkout Pro vía **API de Orders** con `marketplace_fee`, creando la order con el access token del vendedor (por confirmar en 0.3) |
| Comisión | 4% + IVA por defecto, configurable por productora (`fee_bps`) |
| Cargo por servicio | Interruptor por productora: absorber o traspasar al comprador como línea "Cargo por servicio" igual a la comisión |
| Comprador | Compra como invitado (nombre, correo, teléfono), sin cuenta; "mis entradas" con enlace mágico; entradas al portador |
| Mesas VIP | Se vende la mesa completa y se emiten tantos QR como capacidad; sin plano |
| Dominios | Subdominio por productora; dominio propio como opción posterior |
| Confirmación de pago | El webhook solo avisa: el pago siempre se confirma consultando la API de Mercado Pago |
| QR de entradas | Firma Ed25519 (`src/lib/tickets/qr.ts`): el servidor firma y el escáner verifica sin conexión con la clave pública; el código lleva id de entrada e id de evento |
| Devoluciones | Reparto proporcional entre productora y plataforma |

## Mercado Pago

- Checkout Pro sobre la **API de Orders** (`POST /v1/orders` con `marketplace_fee`); la API de
  Preferencias está anunciada como descontinuada. Detalle y fuentes en `docs/mercadopago.md`.
- La firma del webhook se valida con el `WebhookSignatureValidator` del SDK oficial
  (`src/lib/mercadopago/webhook-signature.ts`); no reimplementar la plantilla.
- Los tokens de terceros se cifran con `src/lib/crypto/secretbox.ts` (AES-256-GCM).
- `/api/mp-sandbox/*` es un banco de pruebas temporal (solo existe con `MP_SANDBOX_KEY`);
  se elimina al cerrar la Fase 0.3.

## Riesgos abiertos (se resuelven en el paso 0.3, en sandbox)

1. Si Split 1:1 permite pagar con tarjeta (la guía dice "dinero en cuenta"). Si no, se detiene el proyecto y se replantea.
2. Si los webhooks de pagos creados con token del vendedor llegan a nuestra URL con nuestra firma.
3. Plantilla exacta de la firma del webhook y host de autorización OAuth para Chile: se toman del SDK oficial y del panel.

## Estado

- [x] 0.1 Repo base: Next.js, lint, Vitest, configuración de marca, `.env.example`
- [x] 0.2 Supabase local, migración base, pgTAP, CI en GitHub Actions
- [ ] 0.3 Validación de Mercado Pago en sandbox (punto de control con el dueño del producto) — banco de pruebas listo en `/api/mp-sandbox/*`; **pendiente: ejecutar la prueba y anotar resultados en `docs/mercadopago.md`**
- [x] Fase 1: productoras con RLS, enrutamiento por host, login de staff, equipo e invitaciones, superadmin mínimo
- [ ] Fase 2: conexión Mercado Pago (OAuth) — depende de 0.3
- [x] Fase 3: panel de eventos (eventos, flyers, entradas, mesas VIP, etapas de preventa)
- [x] 4.1 y 4.2: órdenes, comisión, reserva de stock, página pública del evento y reserva
- [ ] 4.3 Preferencia de pago y páginas de retorno — depende de 0.3
