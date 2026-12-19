import { describe, expect, it } from "vitest";

import { saldoPorDevolver } from "../dominio/cascos";
import { unMovimientoDeCascos } from "../dominio/fixtures";
import {
  filasDeCascos,
  filtrarPorTipo,
  historialDeCliente,
  tarjetasDeCascos,
} from "./agregados";

const HOY = "2026-12-15";
const CLIENTES = new Map([
  ["cli-1", "Constructora Norte"],
  ["cli-2", "Desarrollos Cumbres"],
  ["cli-3", "Plásticos Guadalupe"],
]);
const MOVIMIENTOS = [
  unMovimientoDeCascos({ id: "1", cantidad: 5, fecha: "2026-11-01" }),
  unMovimientoDeCascos({ id: "2", cantidad: 2, fecha: "2026-11-10", sentido: "ENTRADA" }),
  unMovimientoDeCascos({ id: "3", cantidad: 4, fecha: "2026-12-10", tipo: "TIPO_24" }),
  unMovimientoDeCascos({ id: "4", clienteId: "cli-2", cantidad: 2, fecha: "2026-12-01" }),
  unMovimientoDeCascos({ id: "5", clienteId: "cli-3", cantidad: 3, fecha: "2026-12-01" }),
  unMovimientoDeCascos({
    id: "6",
    clienteId: "cli-3",
    cantidad: 3,
    fecha: "2026-12-05",
    sentido: "ENTRADA",
  }),
];

describe("saldos de cascos", () => {
  const filas = filasDeCascos(MOVIMIENTOS, HOY, CLIENTES);

  it("el saldo de cada fila coincide con salidas menos entradas del cliente y el tipo", () => {
    for (const fila of filas) {
      expect(fila.saldo).toBe(
        saldoPorDevolver(MOVIMIENTOS, fila.sucursalId, fila.clienteId, fila.tipo),
      );
    }
    expect(filas.map((f) => [f.cliente, f.tipo, f.saldo, f.antiguedad, f.viejo])).toEqual(
      [
        ["Constructora Norte", "TIPO_42", 3, 44, true],
        ["Desarrollos Cumbres", "TIPO_42", 2, 14, false],
        ["Constructora Norte", "TIPO_24", 4, 5, false],
      ],
    );
  });

  it("los clientes sin saldo no aparecen y las tarjetas suman las filas", () => {
    expect(filas.some((f) => f.clienteId === "cli-3")).toBe(false);
    expect(tarjetasDeCascos(filas)).toEqual({
      porDevolver: 9,
      clientesConSaldo: 2,
      masAntiguo: 44,
    });
  });

  it("filtra por tipo y entrega el historial del cliente del más reciente al más viejo", () => {
    expect(filtrarPorTipo(filas, "TIPO_24").map((f) => f.saldo)).toEqual([4]);
    expect(filtrarPorTipo(filas, "TODOS")).toHaveLength(3);
    expect(historialDeCliente(MOVIMIENTOS, "cli-1").map((m) => m.id)).toEqual([
      "3",
      "2",
      "1",
    ]);
  });
});
