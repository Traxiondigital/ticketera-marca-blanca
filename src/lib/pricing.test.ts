import { describe, expect, it } from "vitest";
import { computeOrderAmounts, feeWithIva } from "./pricing";

describe("feeWithIva", () => {
  // Mismos casos que supabase/tests/04_orders.test.sql (private.platform_fee).
  it.each([
    [15000, 400, 714],
    [10000, 400, 476],
    [12345, 350, 514], // 514,169 → baja
    [1250, 400, 60], // 59,5 → medio peso sube
    [10, 400, 0],
    [1000000, 0, 0],
    [0, 400, 0],
    [330000, 400, 15708],
    [30000, 350, 1250], // 1.249,5 → sube
  ])("subtotal %d a %d bps → %d", (subtotal, feeBps, expected) => {
    expect(feeWithIva(subtotal, feeBps)).toBe(expected);
  });

  it("no pierde precisión con montos grandes", () => {
    expect(feeWithIva(2_000_000_000, 10000)).toBe(2_380_000_000);
  });

  it("rechaza montos con decimales y comisiones fuera de rango", () => {
    expect(() => feeWithIva(100.5, 400)).toThrow(RangeError);
    expect(() => feeWithIva(100, -1)).toThrow(RangeError);
    expect(() => feeWithIva(100, 10001)).toThrow(RangeError);
  });
});

describe("computeOrderAmounts", () => {
  const lines = [
    { unitPrice: 15000, quantity: 2 },
    { unitPrice: 300000, quantity: 1 },
  ];

  it("con cargo por servicio, el comprador paga subtotal + comisión con IVA", () => {
    expect(computeOrderAmounts(lines, 400)).toEqual({ subtotal: 330000, serviceFee: 15708, total: 345708 });
  });

  it("si la productora absorbe la comisión, el comprador paga solo el subtotal", () => {
    expect(computeOrderAmounts(lines, 0)).toEqual({ subtotal: 330000, serviceFee: 0, total: 330000 });
  });

  it("la comisión se calcula sobre el subtotal completo, no línea por línea", () => {
    // 3 × $1.250: por línea serían 3 × $60 = $180; sobre el total son $178,5 → $179.
    expect(computeOrderAmounts([{ unitPrice: 1250, quantity: 3 }], 400).serviceFee).toBe(179);
  });

  it("ignora líneas en cero y rechaza cantidades inválidas", () => {
    expect(computeOrderAmounts([{ unitPrice: 15000, quantity: 0 }], 400).total).toBe(0);
    expect(() => computeOrderAmounts([{ unitPrice: 15000, quantity: 1.5 }], 400)).toThrow(RangeError);
  });
});
