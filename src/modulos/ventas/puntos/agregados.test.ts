import { describe, expect, it } from "vitest";

import type { MovimientoDePuntos, ReglaDePuntos } from "../dominio/puntos";
import { filasDeClientes, totalesDePuntos } from "./agregados";

const MOMENTO = "2026-12-01T09:00:00-06:00";
const HOY = "2026-12-07";

function unMovimiento(parcial: Partial<MovimientoDePuntos>): MovimientoDePuntos {
  return {
    id: "pts-1",
    clienteId: "cli-contado",
    tipo: "ACUMULAR",
    puntos: 10,
    anioDeLote: 2026,
    fecha: "2026-06-01",
    referencia: "Factura",
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...parcial,
  };
}

function unaRegla(parcial: Partial<ReglaDePuntos>): ReglaDePuntos {
  return {
    id: "r",
    tipoDeVenta: "CONTADO",
    pesosPorBloque: 50,
    puntosPorBloque: 1,
    valorDelPunto: 1,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...parcial,
  };
}

describe("puntos por cliente", () => {
  const clientes = [
    { id: "cli-contado", nombre: "Contado", diasCredito: 0 },
    { id: "cli-credito", nombre: "Crédito", diasCredito: 30 },
  ];
  const reglas = [
    unaRegla({ tipoDeVenta: "CONTADO", valorDelPunto: 1 }),
    unaRegla({ id: "r2", tipoDeVenta: "CREDITO", valorDelPunto: 0.5 }),
  ];
  const movimientos = [
    unMovimiento({ id: "a", puntos: 10 }),
    unMovimiento({ id: "b", puntos: 40, anioDeLote: 2025, fecha: "2025-05-01" }),
    unMovimiento({ id: "c", clienteId: "cli-credito", puntos: 20 }),
  ];

  it("los puntos vigentes suman solo lotes del año en curso", () => {
    const filas = filasDeClientes(movimientos, clientes, reglas, HOY);
    expect(filas.find((f) => f.clienteId === "cli-contado")?.saldo).toBe(10);
    expect(totalesDePuntos(filas)).toEqual({
      puntos: 30,
      valorEnPesos: 20,
      clientesConSaldo: 2,
    });
  });

  it("el valor en pesos usa la regla del tipo de venta del cliente", () => {
    const filas = filasDeClientes(movimientos, clientes, reglas, HOY);
    expect(filas.find((f) => f.clienteId === "cli-credito")).toMatchObject({
      tipoDeVenta: "CREDITO",
      valorEnPesos: 10,
    });
  });
});
