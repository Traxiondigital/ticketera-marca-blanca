import { Client, Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Prueba de sobreventa con compras realmente simultáneas (conexiones en paralelo),
 * algo que pgTAP no puede hacer en una sola sesión. Requiere la base local: `npm run db:start`.
 */
const DB_URL = process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TENANT = "1c000000-0000-0000-0000-00000000000a";
const EVENT = "2c000000-0000-0000-0000-0000000000a1";
const GENERAL = "3c000000-0000-0000-0000-0000000000a1";
const PREVENTA = "3c000000-0000-0000-0000-0000000000a2";
const TIER = "4c000000-0000-0000-0000-000000000001";

const STOCK = 7;
const BUYERS = 40;

let admin: Client;
let pool: Pool;

async function cleanup() {
  await admin.query("delete from public.orders where tenant_id = $1", [TENANT]);
  await admin.query("delete from public.events where tenant_id = $1", [TENANT]);
  await admin.query("delete from public.tenants where id = $1", [TENANT]);
}

/** Reserva como comprador anónimo. Devuelve el total, o el código de error. */
async function reserve(sellableId: string, quantity: number, buyer: number): Promise<number | string> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("set local role anon");
    const { rows } = await client.query(
      "select public.reserve_order($1, $2::jsonb, $3, $4, $5) as r",
      [EVENT, JSON.stringify([{ sellable_id: sellableId, quantity }]), `Comprador ${buyer}`, `c${buyer}@test.cl`, "912345678"],
    );
    await client.query("commit");
    return rows[0].r.total as number;
  } catch (error) {
    await client.query("rollback");
    return (error as { code?: string }).code ?? "desconocido";
  } finally {
    client.release();
  }
}

beforeAll(async () => {
  admin = new Client({ connectionString: DB_URL });
  await admin.connect();
  pool = new Pool({ connectionString: DB_URL, max: 20 });
  await cleanup();

  await admin.query("insert into public.tenants (id, slug, name, service_fee_mode) values ($1, 'concurrencia-test', 'Concurrencia', 'absorb')", [TENANT]);
  await admin.query(
    "insert into public.events (id, tenant_id, slug, title, starts_at, status) values ($1, $2, 'concurrencia', 'Concurrencia', now() + interval '5 days', 'published')",
    [EVENT, TENANT],
  );
  await admin.query(
    `insert into public.sellables (id, tenant_id, event_id, kind, name, price, stock, max_per_order) values
       ($1, $3, $4, 'ticket', 'General', 10000, ${STOCK}, 4),
       ($2, $3, $4, 'ticket', 'Preventa', 20000, 1000, 1)`,
    [GENERAL, PREVENTA, TENANT, EVENT],
  );
  await admin.query(
    "insert into public.price_tiers (id, tenant_id, sellable_id, name, price, quota) values ($1, $2, $3, 'Etapa 1', 12000, 5)",
    [TIER, TENANT, PREVENTA],
  );
});

afterAll(async () => {
  await cleanup();
  await pool.end();
  await admin.end();
});

describe("reserve_order con compras simultáneas", () => {
  it(`con stock ${STOCK} y ${BUYERS} compradores a la vez, se venden exactamente ${STOCK}`, async () => {
    const results = await Promise.all(Array.from({ length: BUYERS }, (_, i) => reserve(GENERAL, 1, i)));

    const sold = results.filter((r) => typeof r === "number").length;
    const rejected = results.filter((r) => r === "TK001").length;
    expect(sold).toBe(STOCK);
    expect(rejected).toBe(BUYERS - STOCK);

    const { rows } = await admin.query(
      "select coalesce(sum(quantity), 0)::int as units from public.order_items where sellable_id = $1",
      [GENERAL],
    );
    expect(rows[0].units).toBe(STOCK);
  });

  it("con compras de varias unidades nunca se supera el stock", async () => {
    await admin.query("delete from public.orders where tenant_id = $1", [TENANT]);
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => reserve(GENERAL, 3, i)));

    // Stock 7 en compras de 3: caben exactamente 2 (6 unidades); la tercera no alcanza.
    expect(results.filter((r) => typeof r === "number")).toHaveLength(2);
    const { rows } = await admin.query(
      "select coalesce(sum(quantity), 0)::int as units from public.order_items where sellable_id = $1",
      [GENERAL],
    );
    expect(rows[0].units).toBe(6);
  });

  it("el cupo de una etapa de preventa se respeta con compras simultáneas", async () => {
    const results = await Promise.all(Array.from({ length: 30 }, (_, i) => reserve(PREVENTA, 1, i)));

    // Cupo 5 a $12.000 con compras de 1: exactamente 5 al precio de etapa y el resto al normal.
    expect(results.filter((r) => r === 12000)).toHaveLength(5);
    expect(results.filter((r) => r === 20000)).toHaveLength(25);
  });
});
