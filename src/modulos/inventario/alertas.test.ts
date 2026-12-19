import { describe, expect, it } from "vitest";

import {
  alertasCascosSinDevolver,
  alertasCoberturaCritica,
  alertasDanosSinAtender,
} from "./alertas";
import type { CoberturaDeProducto } from "./dominio/cobertura";
import { unDano, unMovimientoDeCascos } from "./dominio/fixtures";

const HOY = "2026-12-15";
const PRODUCTOS = new Map([["prod-1", "Varilla corrugada"]]);

function fila(parcial: Partial<CoberturaDeProducto>): CoberturaDeProducto {
  return {
    productoId: "prod-1",
    sucursalId: "suc-001",
    existencia: 10,
    enTransito: 0,
    consumoDiario: 2,
    dias: 5,
    nivel: "REPONER",
    sugerida: 50,
    ...parcial,
  };
}

describe("daños sin atender", () => {
  it("uno por realizar de 10 días da ATENCION y uno de 40 días da URGENTE, con la ruta del daño", () => {
    const alertas = alertasDanosSinAtender(
      [
        unDano({ id: "dan-10", fecha: "2026-12-05" }),
        unDano({ id: "dan-40", fecha: "2026-11-05" }),
        unDano({ id: "dan-3", fecha: "2026-12-12" }),
      ],
      HOY,
      PRODUCTOS,
    );
    expect(alertas.map((a) => [a.id, a.severidad])).toEqual([
      ["inventario.dano-sin-atender:dan-10", "ATENCION"],
      ["inventario.dano-sin-atender:dan-40", "URGENTE"],
    ]);
    expect(alertas[0]).toMatchObject({
      ruta: "/inventario/danados?id=dan-10",
      permiso: "inventario.danados.ver",
      sucursalId: "suc-001",
    });
  });

  it("un daño finalizado o realizando no genera alerta", () => {
    expect(
      alertasDanosSinAtender(
        [
          unDano({ fecha: "2026-11-01", estatus: "FINALIZADA" }),
          unDano({ id: "b", fecha: "2026-11-01", estatus: "REALIZANDO" }),
        ],
        HOY,
        PRODUCTOS,
      ),
    ).toEqual([]);
  });
});

describe("cobertura crítica", () => {
  it("una sucursal con dos productos por reponer da una sola alerta con su sucursal", () => {
    const alertas = alertasCoberturaCritica(
      [
        fila({ productoId: "a" }),
        fila({ productoId: "b" }),
        fila({ productoId: "c", nivel: "SANA", dias: 40 }),
        fila({ productoId: "d", sucursalId: "suc-002", nivel: "VIGILAR", dias: 15 }),
      ],
      HOY,
    );
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({
      id: "inventario.cobertura-critica:suc-001",
      sucursalId: "suc-001",
      severidad: "ATENCION",
      ruta: "/inventario/cobertura",
      permiso: "inventario.cobertura.ver",
    });
  });

  it("es urgente si alguno de los productos por reponer ya no tiene existencia", () => {
    const [alerta] = alertasCoberturaCritica([fila({ existencia: 0, dias: 0 })], HOY);
    expect(alerta.severidad).toBe("URGENTE");
  });
});

describe("cascos sin devolver", () => {
  it("un saldo de 40 días da una alerta con id por sucursal, cliente y tipo", () => {
    const alertas = alertasCascosSinDevolver(
      [
        unMovimientoDeCascos({
          id: "1",
          cantidad: 3,
          fecha: "2026-11-05",
          sucursalId: "suc-002",
        }),
        unMovimientoDeCascos({ id: "2", cantidad: 2, fecha: "2026-12-10" }),
      ],
      HOY,
      new Map([["cli-1", "Constructora Norte"]]),
    );
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({
      id: "inventario.casco-sin-devolver:suc-002|cli-1|TIPO_42",
      severidad: "ATENCION",
      ruta: "/inventario/cascos",
      permiso: "inventario.cascos.ver",
      sucursalId: "suc-002",
    });
    expect(alertas[0].titulo).toContain("Constructora Norte");
  });
});
