import { describe, expect, it } from "vitest";

import { USUARIO_SISTEMA } from "@/nucleo/datos/contexto";

import {
  cierresPendientes,
  diaCerrado,
  diferenciaDeEfectivo,
  esperadoPorMetodo,
  puedeCerrar,
  puedeIntegrar,
  puedeReabrir,
} from "./cierres";
import type { Pago } from "./tipos";

const HOY = "2026-12-15";

type Cobro = Pick<
  Pago,
  "tipo" | "registradoPor" | "fecha" | "metodo" | "monto" | "sucursalId"
>;

function cobro(extra: Partial<Cobro>): Cobro {
  return {
    tipo: "COBRO",
    registradoPor: "usr-003",
    fecha: "2026-12-14",
    metodo: "EFECTIVO",
    monto: 1_000,
    sucursalId: "suc-001",
    ...extra,
  };
}

const COBROS: Cobro[] = [
  cobro({}),
  cobro({ metodo: "TARJETA", monto: 500 }),
  cobro({ registradoPor: "usr-004", monto: 200 }),
  cobro({ registradoPor: USUARIO_SISTEMA, metodo: "TRANSFERENCIA", monto: 9_000 }),
  cobro({ tipo: "PAGO", monto: 7_000 }),
];

describe("cierre diario del asesor", () => {
  it("lo esperado del asesor es lo que él cobró ese día, por método", () => {
    const esperado = esperadoPorMetodo(COBROS, "usr-003", "2026-12-14");
    expect(esperado.EFECTIVO).toBe(1_000);
    expect(esperado.TARJETA).toBe(500);
    expect(esperado.TRANSFERENCIA).toBe(0);
    expect(diferenciaDeEfectivo(esperado, 950)).toBe(-50);
  });

  it("un segundo cierre del mismo día no se permite y el día aparece cerrado", () => {
    const esperado = esperadoPorMetodo(COBROS, "usr-003", "2026-12-14");
    expect(puedeCerrar([], "usr-003", "2026-12-14", HOY, esperado)).toEqual({
      puede: true,
    });
    const cierres = [{ asesorId: "usr-003", fecha: "2026-12-14" }];
    expect(diaCerrado(cierres, "usr-003", "2026-12-14")).toBe(true);
    expect(diaCerrado(cierres, "usr-004", "2026-12-14")).toBe(false);
    expect(puedeCerrar(cierres, "usr-003", "2026-12-14", HOY, esperado).puede).toBe(
      false,
    );
  });

  it("no se cierra un día futuro ni uno sin cobros", () => {
    const vacio = esperadoPorMetodo(COBROS, "usr-003", "2026-12-10");
    expect(puedeCerrar([], "usr-003", "2026-12-10", HOY, vacio).puede).toBe(false);
    const esperado = esperadoPorMetodo(COBROS, "usr-003", "2026-12-14");
    expect(puedeCerrar([], "usr-003", "2026-12-16", HOY, esperado).puede).toBe(false);
  });

  it("el asesor no puede reabrir su propio cierre; otro sí, y solo si está cerrado", () => {
    const cierre = { estado: "CERRADO" as const, asesorId: "usr-003" };
    expect(puedeReabrir(cierre, "usr-003").puede).toBe(false);
    expect(puedeReabrir(cierre, "usr-001")).toEqual({ puede: true });
    expect(puedeReabrir({ ...cierre, estado: "DEPOSITADO" }, "usr-001").puede).toBe(
      false,
    );
  });

  it("solo se integra un cierre cerrado con efectivo", () => {
    expect(puedeIntegrar({ estado: "CERRADO", efectivoEntregado: 950 })).toEqual({
      puede: true,
    });
    expect(puedeIntegrar({ estado: "CERRADO", efectivoEntregado: 0 }).puede).toBe(false);
    expect(puedeIntegrar({ estado: "DEPOSITADO", efectivoEntregado: 950 }).puede).toBe(
      false,
    );
  });

  it("los pendientes son días anteriores con cobros y sin cierre, dentro de 7 días", () => {
    const pagos: Cobro[] = [
      ...COBROS,
      cobro({ fecha: "2026-12-05" }),
      cobro({ fecha: HOY }),
      cobro({ registradoPor: USUARIO_SISTEMA, fecha: "2026-12-12" }),
    ];
    const pendientes = cierresPendientes(
      pagos,
      [{ asesorId: "usr-004", fecha: "2026-12-14" }],
      HOY,
    );
    expect(pendientes.map((p) => [p.asesorId, p.fecha])).toEqual([
      ["usr-003", "2026-12-14"],
    ]);
  });
});
