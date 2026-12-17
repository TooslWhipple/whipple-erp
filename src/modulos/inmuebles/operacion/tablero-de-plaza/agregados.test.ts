import { describe, expect, it } from "vitest";

import type { CuentaPorCobrar } from "@/modulos/finanzas";
import type {
  CentroDeMantenimiento,
  OrdenDeMantenimiento,
} from "@/modulos/mantenimiento";

import { crearContrato, crearLocal, crearPlaza } from "../../dominio/fixtures";
import { primeraCorrida } from "../dominio/rentas";
import {
  plazaPorOmision,
  rentasPendientesDePlaza,
  segmentosDeEstatus,
  ultimosMantenimientos,
  usoDeLaPlaza,
} from "./agregados";

const MOMENTO = "2026-12-01T09:00:00-06:00";

function centro(
  id: string,
  plazaId: string,
  tipo: CentroDeMantenimiento["tipo"] = "INMUEBLE",
) {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    nombre: id,
    tipo,
    referencia: { modulo: "inmuebles" as const, id: plazaId },
  };
}

function orden(id: string, cambios: Partial<OrdenDeMantenimiento>): OrdenDeMantenimiento {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    folio: `OM-2026-${id}`,
    centroId: "cen-1",
    equipo: "Local A-01",
    titulo: "Fuga",
    descripcion: "",
    tipo: "CORRECTIVO",
    categoria: "PLOMERIA",
    estatus: "PROGRAMADA",
    fechaProgramada: "2026-12-10",
    costoEstimado: 0,
    evidenciaAntes: [],
    evidenciaDespues: [],
    ...cambios,
  };
}

describe("uso y estatus de la plaza", () => {
  const locales = [
    crearLocal({ id: "l1", estatus: "OCUPADO" }),
    crearLocal({ id: "l2", estatus: "OCUPADO" }),
    crearLocal({ id: "l3", estatus: "EN_COTIZACION" }),
    crearLocal({ id: "l4", estatus: "EN_COTIZACION" }),
    crearLocal({ id: "l5", estatus: "DISPONIBLE" }),
  ];

  it("el uso es de firmados sobre el total", () => {
    expect(usoDeLaPlaza(locales)).toEqual({ firmados: 2, total: 5, fraccion: 0.4 });
  });

  it("separa negociación de proceso de firma por el contrato en firma", () => {
    const contratos = [crearContrato({ id: "c4", localId: "l4", estado: "EN_FIRMA" })];
    expect(segmentosDeEstatus(locales, contratos)).toEqual({
      VACANTE: 1,
      NEGOCIACION: 1,
      FIRMA: 1,
      FIRMADO: 2,
      PREVENTA: 0,
    });
  });

  it("abre por omisión la primera plaza en operación", () => {
    const plazas = [
      crearPlaza({ id: "p1", nombre: "Alameda", estatus: "PREVENTA" }),
      crearPlaza({ id: "p2", nombre: "Bosques" }),
      crearPlaza({ id: "p3", nombre: "Cumbres" }),
    ];
    expect(plazaPorOmision(plazas)?.id).toBe("p2");
    expect(plazaPorOmision([])).toBeUndefined();
  });
});

describe("rentas pendientes de la plaza", () => {
  it("cuenta las rentas con saldo de sus locales y deja fuera las de oficina", () => {
    const contratos = [
      crearContrato({ id: "c1", localId: "l1", inicio: "2025-01-10" }),
      crearContrato({ id: "c2", localId: "l9", inicio: "2025-01-10" }),
    ];
    const locales = [
      crearLocal({ id: "l1", plazaId: "plz-1" }),
      crearLocal({ id: "l9", plazaId: "plz-2" }),
    ];
    const cuentas: CuentaPorCobrar[] = primeraCorrida(
      [...contratos, { ...contratos[0], id: "cof-1" }],
      [],
      "2026-12-12",
    );
    expect(rentasPendientesDePlaza(cuentas, contratos, locales, "plz-1")).toEqual({
      cuentas: 1,
      saldo: 11_020,
    });
  });
});

describe("últimos mantenimientos", () => {
  it("solo las órdenes de los centros de la plaza, la más reciente primero, con «Sin asignar»", () => {
    const centros = [
      centro("cen-1", "plz-1"),
      centro("cen-2", "plz-2"),
      centro("cen-3", "plz-1", "OBRA"),
    ];
    const filas = ultimosMantenimientos(
      [
        orden("1", { fechaProgramada: "2026-12-01", proveedorId: "prov-1" }),
        orden("2", { fechaProgramada: "2026-12-12" }),
        orden("3", { centroId: "cen-2" }),
        orden("4", { centroId: "cen-3" }),
        orden("5", { fechaProgramada: "2026-12-05", sedeId: "sed-1" }),
      ],
      centros,
      "plz-1",
      new Map([["prov-1", "Plomería del Norte"]]),
      new Map([["sed-1", "Taller Matriz"]]),
    );
    expect(filas.map((f) => [f.orden.id, f.responsable])).toEqual([
      ["2", "Sin asignar"],
      ["5", "Taller Matriz"],
      ["1", "Plomería del Norte"],
    ]);
  });
});
