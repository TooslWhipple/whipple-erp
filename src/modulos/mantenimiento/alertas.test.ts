import { describe, expect, it } from "vitest";

import {
  alertasEquiposDetenidos,
  alertasOrdenesVencidas,
  alertasPresupuesto,
  alertasVencimientos,
} from "./alertas";
import {
  crearActivo,
  crearAutorizacion,
  crearIngreso,
  crearOrden,
  crearSede,
} from "./dominio/fixtures";
import type { CentroDeMantenimiento, PresupuestoDeMantenimiento } from "./dominio/tipos";

const HOY = "2026-12-13";
const MOMENTO = "2026-01-01T09:00:00-06:00";

function centro(id: string, sucursalId: string): CentroDeMantenimiento {
  return {
    id,
    sucursalId,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    nombre: `Centro ${id}`,
    tipo: "GENERAL",
  };
}

function presupuesto(
  id: string,
  centroId: string,
  monto: number,
): PresupuestoDeMantenimiento {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    centroId,
    anio: 2026,
    monto,
  };
}

describe("alertas de presupuesto", () => {
  it("un centro al 85% da alerta de ATENCION y uno al 110% da URGENTE, cada una con el sucursalId de su centro", () => {
    const centros = [
      centro("cmt-a", "suc-001"),
      centro("cmt-b", "suc-002"),
      centro("cmt-c", "suc-001"),
    ];
    const presupuestos = [
      presupuesto("pmt-a", "cmt-a", 100_000),
      presupuesto("pmt-b", "cmt-b", 100_000),
      presupuesto("pmt-c", "cmt-c", 100_000),
    ];
    const ordenes = [
      crearOrden({ id: "o1", centroId: "cmt-a", costoEstimado: 85_000 }),
      crearOrden({
        id: "o2",
        centroId: "cmt-b",
        costoEstimado: 60_000,
        costoReal: 110_000,
        estatus: "FINALIZADA",
      }),
      crearOrden({ id: "o3", centroId: "cmt-c", costoEstimado: 50_000 }),
      crearOrden({ id: "omt-1", centroId: "cmt-c", costoEstimado: 60_000 }),
    ];
    const alertas = alertasPresupuesto(
      presupuestos,
      centros,
      ordenes,
      [crearAutorizacion()],
      HOY,
    );
    expect(alertas.map((a) => [a.id, a.severidad, a.sucursalId])).toEqual([
      ["mantenimiento.presupuesto-en-alerta:pmt-a", "ATENCION", "suc-001"],
      ["mantenimiento.presupuesto-en-alerta:pmt-b", "URGENTE", "suc-002"],
    ]);
    expect(alertas[0]).toMatchObject({
      ruta: "/mantenimiento/presupuestos",
      permiso: "mantenimiento.presupuestos.ver",
      modulo: "mantenimiento",
    });
  });
});

describe("alertas de órdenes, talleres y vencimientos", () => {
  it("una por orden vencida, que lleva a Órdenes", () => {
    const alertas = alertasOrdenesVencidas(
      [
        crearOrden({ id: "o1", fechaProgramada: "2026-12-01", sucursalId: "suc-002" }),
        crearOrden({ id: "o2", fechaProgramada: "2026-12-20" }),
        crearOrden({ id: "o3", fechaProgramada: "2026-12-01", estatus: "EN_PROCESO" }),
      ],
      HOY,
    );
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({
      id: "mantenimiento.orden-vencida:o1",
      severidad: "ATENCION",
      ruta: "/mantenimiento/ordenes?id=o1",
      permiso: "mantenimiento.ordenes.ver",
      sucursalId: "suc-002",
    });
  });

  it("los equipos con más de 60 días en taller", () => {
    const activos = [
      crearActivo({ id: "a1", estatus: "EN_TALLER" }),
      crearActivo({ id: "a2", estatus: "POR_DIAGNOSTICAR" }),
    ];
    const ingresos = [
      crearIngreso({ id: "i1", activoId: "a1", fechaEntrada: "2026-10-01" }),
      crearIngreso({ id: "i2", activoId: "a2", fechaEntrada: "2026-11-01" }),
    ];
    const alertas = alertasEquiposDetenidos(activos, ingresos, [], [crearSede()], HOY);
    expect(alertas.map((a) => a.id)).toEqual([
      "mantenimiento.equipo-detenido-en-taller:i1",
    ]);
    expect(alertas[0]).toMatchObject({
      severidad: "ATENCION",
      ruta: "/mantenimiento/talleres",
      permiso: "mantenimiento.talleres.ver",
    });
  });

  it("garantía o certificación a 30 días o menos es ATENCION; ya vencida, URGENTE", () => {
    const alertas = alertasVencimientos(
      [
        crearActivo({ id: "a1", garantiaHasta: "2027-01-10" }),
        crearActivo({ id: "a2", certificacionHasta: "2026-12-01" }),
        crearActivo({ id: "a3", certificacionHasta: "2027-01-20" }),
      ],
      HOY,
    );
    expect(alertas.map((a) => [a.id, a.severidad])).toEqual([
      ["mantenimiento.vencimiento-proximo:a2:certificacion", "URGENTE"],
      ["mantenimiento.vencimiento-proximo:a1:garantia", "ATENCION"],
    ]);
    expect(alertas[0]).toMatchObject({
      ruta: "/mantenimiento/activos",
      permiso: "mantenimiento.activos.ver",
    });
  });
});
