import { describe, expect, it } from "vitest";

import {
  claveDeTransito,
  coberturaPorSucursal,
  type MovimientoInventario,
} from "@/modulos/inventario";

import {
  DIAS_DE_EXCESO,
  combinarTransito,
  enTransitoDeTraspasos,
  sugerenciasDeBalanceo,
} from "./balanceo";
import { unTraspaso } from "./fixtures";

const HOY = "2026-12-15";
const PRODUCTOS = [{ id: "prod-1", inventariable: true }];

let consecutivo = 0;
function movimiento(
  cambios: Partial<MovimientoInventario> &
    Pick<MovimientoInventario, "tipo" | "cantidad" | "almacenId" | "sucursalId">,
): MovimientoInventario {
  consecutivo += 1;
  return {
    id: `minv-${consecutivo}`,
    creadoEn: "2026-12-01T09:00:00-06:00",
    actualizadoEn: "2026-12-01T09:00:00-06:00",
    origen: cambios.tipo === "ENTRADA" ? "ORDEN_COMPRA" : "VENTA",
    productoId: "prod-1",
    fecha: "2026-12-01",
    costoUnitario: 10,
    referencia: `REF-${consecutivo}`,
    registradoPor: "usr-1",
    ...cambios,
  };
}

/** Matriz con `existencia` sin consumo y Guadalajara con 23 y 2.69 piezas diarias (9 días). */
function escenario(existenciaMatriz: number, consumoMatriz = 0): MovimientoInventario[] {
  return [
    movimiento({
      tipo: "ENTRADA",
      cantidad: existenciaMatriz + consumoMatriz,
      almacenId: "alm-1",
      sucursalId: "suc-001",
      fecha: "2026-06-01",
    }),
    ...(consumoMatriz > 0
      ? [
          movimiento({
            tipo: "SALIDA",
            cantidad: consumoMatriz,
            almacenId: "alm-1",
            sucursalId: "suc-001",
          }),
        ]
      : []),
    movimiento({
      tipo: "ENTRADA",
      cantidad: 426.5,
      almacenId: "alm-2",
      sucursalId: "suc-002",
      fecha: "2026-06-01",
    }),
    movimiento({
      tipo: "SALIDA",
      cantidad: 403.5,
      almacenId: "alm-2",
      sucursalId: "suc-002",
    }),
  ];
}

function mostrador(matriz: number, guadalajara = 23): Map<string, number> {
  return new Map([
    [claveDeTransito("suc-001", "prod-1"), matriz],
    [claveDeTransito("suc-002", "prod-1"), guadalajara],
  ]);
}

describe("sugerencias de balanceo", () => {
  it("con 602 sin consumo en la Matriz y 9 días en Guadalajara, manda las 58 que faltan", () => {
    const cobertura = coberturaPorSucursal(escenario(602), PRODUCTOS, HOY);
    const guadalajara = cobertura.find((fila) => fila.sucursalId === "suc-002");
    expect(guadalajara?.consumoDiario).toBeCloseTo(2.69, 6);
    expect(guadalajara?.nivel).toBe("REPONER");
    expect(sugerenciasDeBalanceo(cobertura, mostrador(602))).toEqual([
      {
        productoId: "prod-1",
        origenSucursalId: "suc-001",
        destinoSucursalId: "suc-002",
        cantidad: 58,
        diasOrigen: null,
        diasDestino: guadalajara?.dias,
        existenciaOrigen: 602,
        existenciaDestino: 23,
        consumoOrigen: 0,
        consumoDestino: guadalajara?.consumoDiario,
      },
    ]);
  });

  it("si al origen solo le sobran 30 sobre su objetivo, manda 30", () => {
    // 0.8 piezas diarias: su objetivo es 24, y con 54 (67.5 días, exceso) le sobran 30.
    const cobertura = coberturaPorSucursal(escenario(54, 120), PRODUCTOS, HOY);
    expect(cobertura.find((f) => f.sucursalId === "suc-001")?.dias).toBeGreaterThan(
      DIAS_DE_EXCESO,
    );
    expect(sugerenciasDeBalanceo(cobertura, mostrador(54))[0].cantidad).toBe(30);
    // Con 48 son 60 días justos: no es exceso y no se sugiere nada.
    const justo = coberturaPorSucursal(escenario(48, 120), PRODUCTOS, HOY);
    expect(sugerenciasDeBalanceo(justo, mostrador(48))).toEqual([]);
  });

  it("un traspaso en tránsito de 58 hacia el destino elimina la sugerencia", () => {
    const transito = combinarTransito(
      new Map(),
      enTransitoDeTraspasos([unTraspaso({ cantidad: 58 })]),
    );
    const cobertura = coberturaPorSucursal(escenario(602), PRODUCTOS, HOY, transito);
    expect(sugerenciasDeBalanceo(cobertura, mostrador(602))).toEqual([]);
  });

  it("con las dos sucursales sanas o con una sola sucursal no hay sugerencias", () => {
    const sanas = coberturaPorSucursal(escenario(602), PRODUCTOS, HOY).map((fila) => ({
      ...fila,
      nivel: "SANA" as const,
    }));
    expect(sugerenciasDeBalanceo(sanas, mostrador(602))).toEqual([]);
    const soloMatriz = coberturaPorSucursal(escenario(602), PRODUCTOS, HOY).filter(
      (fila) => fila.sucursalId === "suc-001",
    );
    expect(sugerenciasDeBalanceo(soloMatriz, mostrador(602))).toEqual([]);
  });

  it("si el exceso está en el almacén de obra, se topa a lo del almacén general", () => {
    const cobertura = coberturaPorSucursal(escenario(602), PRODUCTOS, HOY);
    expect(sugerenciasDeBalanceo(cobertura, mostrador(20))[0].cantidad).toBe(20);
    expect(sugerenciasDeBalanceo(cobertura, mostrador(0))).toEqual([]);
  });
});

describe("tránsito", () => {
  it("solo cuenta lo enviado y no recibido, y suma compras con traspasos", () => {
    const traspasos = enTransitoDeTraspasos([
      unTraspaso({ cantidad: 10 }),
      unTraspaso({ id: "tsu-2", cantidad: 5 }),
      unTraspaso({ id: "tsu-3", cantidad: 7, estado: "RECIBIDO" }),
    ]);
    const clave = claveDeTransito("suc-002", "prod-1");
    expect(traspasos.get(clave)).toBe(15);
    const combinado = combinarTransito(
      new Map([
        [clave, 4],
        ["otra", 1],
      ]),
      traspasos,
    );
    expect(combinado.get(clave)).toBe(19);
    expect(combinado.get("otra")).toBe(1);
  });
});
