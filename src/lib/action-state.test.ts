import { describe, expect, it } from "vitest";
import { dbErrorMessage } from "./action-state";

describe("dbErrorMessage", () => {
  it("muestra los mensajes que redactan nuestras funciones", () => {
    expect(dbErrorMessage({ code: "42501", message: "No tienes permiso para invitar con ese rol" })).toBe(
      "No tienes permiso para invitar con ese rol",
    );
    expect(dbErrorMessage({ code: "23505", message: "Esa persona ya es parte del equipo" })).toBe(
      "Esa persona ya es parte del equipo",
    );
  });

  it("muestra los errores de negocio de la venta", () => {
    expect(dbErrorMessage({ code: "TK001", message: "Solo quedan 3 de «General»." })).toBe("Solo quedan 3 de «General».");
  });

  it("explica por qué no se puede eliminar algo con ventas", () => {
    expect(dbErrorMessage({ code: "23503", message: "update or delete on table violates foreign key" })).toBe(
      "No se puede eliminar porque ya tiene ventas asociadas.",
    );
  });

  it("no filtra mensajes internos de Postgres", () => {
    expect(dbErrorMessage({ code: "42501", message: "permission denied for table tenants" })).toBe(
      "No tienes permiso para hacer esto.",
    );
    expect(
      dbErrorMessage({ code: "23505", message: 'duplicate key value violates unique constraint "tenants_slug_key"' }),
    ).toBe("Ya existe un registro con esos datos.");
    expect(dbErrorMessage({ code: "23514", message: 'new row violates check constraint "x"' })).toBe(
      "Revisa los datos ingresados.",
    );
    expect(dbErrorMessage({ message: "connection refused" })).toBe("Ocurrió un error. Inténtalo de nuevo.");
  });
});
