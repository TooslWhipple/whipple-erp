import { describe, expect, it } from "vitest";

import {
  filasDeTaller,
  resumenDeTaller,
  type Activo,
  type IngresoATaller,
  type TipoDeEquipo,
} from "@/modulos/mantenimiento";

import {
  DIAS_EQUIVALENTES,
  equiposEnRiesgo,
  resumenDeRiesgo,
  riesgoPorServicio,
} from "./riesgo";

const HOY = "2026-12-17";
const MOMENTO = "2026-01-01T09:00:00-06:00";

function tipo(clave: string, nombre: string, tarifaDiaria?: number): TipoDeEquipo {
  return {
    id: `teq-${clave}`,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    clave,
    nombre,
    familia: "MAQUINARIA",
    ...(tarifaDiaria === undefined ? {} : { tarifaDiaria }),
    componentes: [],
  };
}

function activo(
  id: string,
  tipoClave: string,
  estatus: Activo["estatus"],
  zona: string,
  componenteClave?: string,
): Activo {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    serie: `${tipoClave}-${id}`,
    tipoClave,
    ...(componenteClave ? { componenteClave } : {}),
    descripcion: tipoClave,
    fechaCompra: "2024-01-01",
    zona,
    ubicacion: { tipo: "TALLER", id: "sed-t", nombre: "Taller" },
    estatus,
    movimientos: [],
  };
}

function ingreso(id: string, activoId: string, sedeId: string): IngresoATaller {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    activoId,
    sedeId,
    fechaEntrada: "2026-12-01",
    motivo: "Falla",
  };
}

const TIPOS = [
  tipo("RET", "Retroexcavadora", 4_500),
  tipo("GEN", "Generador", 1_800),
  tipo("BOM", "Bomba"),
];

const ACTIVOS = [
  activo("a1", "RET", "EN_TALLER", "Norte"),
  activo("a2", "GEN", "POR_DIAGNOSTICAR", "Norte"),
  activo("a3", "GEN", "DIAGNOSTICADO", "Sur"),
  activo("a4", "BOM", "DIAGNOSTICADO", "Sur"),
  activo("a5", "GEN", "DIAGNOSTICADO", "Sur", "motor"),
  activo("a6", "RET", "DISPONIBLE", "Sur"),
  activo("a7", "BOM", "DISPONIBLE", "Norte"),
];

const INGRESOS = [
  ingreso("i1", "a1", "sed-norte"),
  ingreso("i2", "a2", "sed-norte"),
  ingreso("i3", "a3", "sed-sur"),
  ingreso("i4", "a4", "sed-sur"),
  ingreso("i5", "a5", "sed-sur"),
];

const FILAS = filasDeTaller(ACTIVOS, INGRESOS, [], HOY);
const SERVICIOS = [{ id: "srv-0001", activoIds: ["a1", "a6"] }];

function equipos(incluirDisponible: boolean, zona?: string) {
  return equiposEnRiesgo({
    filas: FILAS,
    activos: ACTIVOS,
    tipos: TIPOS,
    servicios: SERVICIOS,
    incluirDisponible,
    zona,
  });
}

describe("riesgo económico", () => {
  it("el riesgo diario de lo detenido es el riesgo diario de Talleres con las mismas filas", () => {
    const resumen = resumenDeRiesgo(equipos(false));
    expect(resumen.diario).toBe(resumenDeTaller(FILAS, TIPOS).riesgoDiario);
    expect(resumen.diario).toBe(8_100);
    expect(resumen.detenidos).toBe(4);
    const norte = filasDeTaller(ACTIVOS, INGRESOS, [], HOY, "sed-norte");
    expect(resumenDeRiesgo(equipos(false, "Norte")).diario).toBe(
      resumenDeTaller(norte, TIPOS).riesgoDiario,
    );
  });

  it("30 días es el diario por 30, y los tres estatus suman el diario", () => {
    const resumen = resumenDeRiesgo(equipos(false));
    expect(resumen.treintaDias).toBe(resumen.diario * DIAS_EQUIVALENTES);
    expect(
      resumen.porEstatus.EN_TALLER +
        resumen.porEstatus.POR_DIAGNOSTICAR +
        resumen.porEstatus.DIAGNOSTICADO,
    ).toBe(resumen.diario);
  });

  it("las barras por región y por partida suman el total", () => {
    for (const incluir of [false, true]) {
      const resumen = resumenDeRiesgo(equipos(incluir));
      const suma = (barras: readonly { monto: number }[]) =>
        barras.reduce((total, b) => total + b.monto, 0);
      expect(suma(resumen.porZona)).toBe(resumen.total);
      expect(suma(resumen.porPartida)).toBe(resumen.total);
      const participaciones = resumen.porZona.map((b) => b.participacion);
      expect(participaciones.reduce((total, p) => total + p, 0)).toBeCloseTo(1);
      expect(resumen.porPartida[0].monto).toBeGreaterThanOrEqual(
        resumen.porPartida[resumen.porPartida.length - 1].monto,
      );
    }
  });

  it("incluir disponibles suma su tarifa solo en «disponible sin rentar», no en el diario", () => {
    const solo = resumenDeRiesgo(equipos(false));
    const con = resumenDeRiesgo(equipos(true));
    expect(con.diario).toBe(solo.diario);
    expect(solo.disponibleSinRentar).toBe(0);
    // La bomba disponible no tiene tarifa: no entra.
    expect(con.disponibleSinRentar).toBe(4_500);
    expect(con.total).toBe(solo.diario + 4_500);
  });

  it("una pieza suelta no aparece y un tipo sin tarifa no suma", () => {
    const lista = equipos(false);
    expect(lista.some((e) => e.activo.id === "a5")).toBe(false);
    expect(lista.find((e) => e.activo.id === "a4")?.tarifa).toBe(0);
  });

  it("detalle por servicio: los ligados y la fila «Sin servicio ligado»", () => {
    const filas = riesgoPorServicio(equipos(true), SERVICIOS);
    expect(filas).toEqual([
      { servicioId: "srv-0001", equipos: 1, diario: 4_500, treintaDias: 135_000 },
      { equipos: 3, diario: 3_600, treintaDias: 108_000 },
    ]);
    expect(riesgoPorServicio([], SERVICIOS)).toEqual([]);
  });
});
