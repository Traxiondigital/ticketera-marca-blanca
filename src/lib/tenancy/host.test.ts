import { describe, expect, it } from "vitest";
import { classifyHost, isCustomDomainKey } from "./host";

const ROOT = "entradas.cl";

describe("classifyHost", () => {
  it.each(["entradas.cl", "www.entradas.cl", "ENTRADAS.CL", "entradas.cl:443", "entradas.cl."])(
    "%s es la plataforma",
    (host) => {
      expect(classifyHost(host, ROOT)).toEqual({ kind: "platform" });
    },
  );

  it("un subdominio es una productora identificada por su slug", () => {
    expect(classifyHost("club-noche.entradas.cl", ROOT)).toEqual({ kind: "tenant", key: "club-noche" });
    expect(classifyHost("Club-Noche.Entradas.cl:3000", ROOT)).toEqual({ kind: "tenant", key: "club-noche" });
  });

  it("funciona en local con localhost y puerto", () => {
    expect(classifyHost("localhost:3000", "localhost:3000")).toEqual({ kind: "platform" });
    expect(classifyHost("demo.localhost:3000", "localhost:3000")).toEqual({ kind: "tenant", key: "demo" });
  });

  it("otro dominio es un dominio propio", () => {
    expect(classifyHost("tickets.clubnoche.cl", ROOT)).toEqual({ kind: "tenant", key: "tickets.clubnoche.cl" });
  });

  it("un subdominio de varios niveles no se interpreta como slug", () => {
    expect(classifyHost("a.b.entradas.cl", ROOT)).toEqual({ kind: "tenant", key: "a.b.entradas.cl" });
  });

  it("un dominio que solo termina parecido al raíz no es la plataforma", () => {
    expect(classifyHost("falsoentradas.cl", ROOT)).toEqual({ kind: "tenant", key: "falsoentradas.cl" });
  });

  it("las vistas previas de Vercel son la plataforma", () => {
    expect(classifyHost("proyecto-abc123.vercel.app", ROOT)).toEqual({ kind: "platform" });
  });
});

describe("isCustomDomainKey", () => {
  it("distingue slug de dominio propio", () => {
    expect(isCustomDomainKey("club-noche")).toBe(false);
    expect(isCustomDomainKey("tickets.clubnoche.cl")).toBe(true);
  });
});
