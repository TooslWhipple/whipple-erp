import { describe, expect, it } from "vitest";

import { PARTIDA_VACIA, cotizacionVacia, esquemaCotizacion } from "./esquemas";

const HOY = "2026-12-07";

function valida(cambios: Partial<ReturnType<typeof cotizacionVacia>> = {}) {
  return {
    ...cotizacionVacia(HOY, "usr-010"),
    clienteId: "cli-0001",
    partidas: [{ ...PARTIDA_VACIA, descripcion: "Cemento gris", precioUnitario: 250 }],
    ...cambios,
  };
}

function errores(valores: unknown): string[] {
  const resultado = esquemaCotizacion.safeParse(valores);
  return resultado.success ? [] : resultado.error.issues.map((i) => i.message);
}

describe("esquemaCotizacion", () => {
  it("acepta una cotización completa con vigencia de 15 días", () => {
    expect(errores(valida())).toEqual([]);
    expect(cotizacionVacia(HOY, "usr-010").vigencia).toBe("2026-12-22");
  });

  it("rechaza una cotización sin partidas", () => {
    expect(errores(valida({ partidas: [] }))).toContain("Agrega al menos una partida.");
  });

  it("rechaza una partida con cantidad cero", () => {
    const partida = { ...valida().partidas[0], cantidad: 0 };
    expect(errores(valida({ partidas: [partida] }))).toContain(
      "La cantidad debe ser mayor que cero.",
    );
  });

  it("rechaza un descuento mayor a 100", () => {
    const partida = { ...valida().partidas[0], descuento: 120 };
    expect(errores(valida({ partidas: [partida] }))).toContain(
      "El descuento va de 0 a 100%.",
    );
  });

  it("rechaza una vigencia anterior a la fecha", () => {
    expect(errores(valida({ vigencia: "2026-12-01" }))).toContain(
      "La vigencia no puede ser anterior a la fecha.",
    );
  });

  it("exige el cliente o el prospecto según el destinatario", () => {
    expect(errores(valida({ clienteId: "" }))).toContain("Elige el cliente.");
    expect(errores(valida({ destinatario: "prospecto" }))).toContain(
      "Elige el prospecto.",
    );
  });

  it("rechaza una tasa de IVA fuera de 16, 8 o 0%", () => {
    expect(errores(valida({ tasaIva: 0.1 }))).toContain(
      "La tasa de IVA debe ser 16, 8 o 0%.",
    );
  });
});

describe("cotizacionVacia", () => {
  it("con un cliente de partida trae su clienteId y destinatario «cliente»", () => {
    const formulario = cotizacionVacia(HOY, "usr-010", "cli-0007");
    expect(formulario.clienteId).toBe("cli-0007");
    expect(formulario.destinatario).toBe("cliente");
  });

  it("sin cliente de partida trae lo de siempre", () => {
    expect(cotizacionVacia(HOY, "usr-010")).toEqual({
      ...cotizacionVacia(HOY, "usr-010", undefined),
      clienteId: "",
      destinatario: "cliente",
      prospectoId: "",
    });
    expect(cotizacionVacia(HOY, "usr-010").clienteId).toBe("");
  });
});
