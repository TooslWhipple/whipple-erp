import { describe, expect, it } from "vitest";

import {
  entradaDeRuta,
  esquemaNuevaRuta,
  esquemaParametros,
  nuevaRutaVacia,
} from "./esquemas";

const HOY = "2026-12-07";

function errores(resultado: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return Object.fromEntries(
    (resultado.error?.issues ?? []).map((issue) => [issue.path.join("."), issue.message]),
  );
}

const PARADA = {
  clienteId: "cli-0002",
  pedidoId: "ped-0061",
  motivo: "Entrega del pedido",
};

describe("esquema de la nueva ruta", () => {
  it("rechaza una ruta de reparto sin unidad", () => {
    const resultado = esquemaNuevaRuta.safeParse({
      ...nuevaRutaVacia("REPARTO", HOY),
      paradas: [PARADA],
    });
    expect(errores(resultado)).toEqual({
      unidadId: "Elige la unidad de la ruta de reparto.",
    });
  });

  it("rechaza una ruta de visitas sin vendedor", () => {
    const resultado = esquemaNuevaRuta.safeParse({
      ...nuevaRutaVacia("VISITAS", HOY),
      paradas: [{ ...PARADA, pedidoId: "" }],
    });
    expect(errores(resultado)).toEqual({
      operadorId: "Elige al vendedor de la ruta de visitas.",
    });
  });

  it("rechaza una ruta sin paradas", () => {
    const resultado = esquemaNuevaRuta.safeParse({
      ...nuevaRutaVacia("VISITAS", HOY),
      operadorId: "usr-010",
    });
    expect(errores(resultado)).toEqual({ paradas: "Marca al menos una parada." });
  });

  it("arma la entrada del servicio sin pedidos en las visitas", () => {
    const visitas = entradaDeRuta({
      ...nuevaRutaVacia("VISITAS", HOY),
      operadorId: "usr-010",
      paradas: [{ ...PARADA, pedidoId: "" }],
    });
    expect(visitas).toEqual({
      tipo: "VISITAS",
      fecha: HOY,
      salida: "09:00",
      operadorId: "usr-010",
      paradas: [{ clienteId: "cli-0002", motivo: "Entrega del pedido" }],
    });
  });
});

describe("esquema de parámetros de traslado", () => {
  const VALIDOS = {
    costoPorKm: 2,
    rendimientoKmPorLitro: 11,
    presupuestoGasolinaMes: 1500,
    topeGasolinaMes: 1900,
  };

  it("acepta los parámetros iniciales", () => {
    expect(esquemaParametros.safeParse(VALIDOS).success).toBe(true);
  });

  it("rechaza un tope menor que el presupuesto con la regla del dominio", () => {
    const resultado = esquemaParametros.safeParse({ ...VALIDOS, topeGasolinaMes: 1000 });
    expect(errores(resultado)).toEqual({
      topeGasolinaMes: "El tope de gasolina no puede ser menor que el presupuesto.",
    });
  });
});
