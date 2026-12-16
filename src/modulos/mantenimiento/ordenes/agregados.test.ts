import { describe, expect, it } from "vitest";

import { crearOrden } from "../dominio/fixtures";
import type { CentroDeMantenimiento } from "../dominio/tipos";
import {
  FILTRO_INICIAL,
  calendarioDelMes,
  columnasPorEstado,
  filasDeOrdenes,
  filtrarOrdenes,
  indicadoresOrdenes,
} from "./agregados";

const HOY = "2026-12-09";
const MOMENTO = "2026-01-01T09:00:00-06:00";
const centros: CentroDeMantenimiento[] = ["cmt-1", "cmt-2"].map((id) => ({
  id,
  sucursalId: "suc-001",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
  nombre: id,
  tipo: "GENERAL",
}));

const ordenes = [
  crearOrden({ id: "o1", fechaProgramada: "2026-12-01" }),
  crearOrden({ id: "o2", fechaProgramada: "2026-12-15", centroId: "cmt-2" }),
  crearOrden({
    id: "o3",
    fechaProgramada: "2026-12-15",
    estatus: "EN_PROCESO",
    activoId: "a",
  }),
  crearOrden({ id: "o4", fechaProgramada: "2026-11-30", estatus: "FINALIZADA" }),
  crearOrden({ id: "o5", fechaProgramada: "2027-01-04", tipo: "PREVENTIVO" }),
];
const filas = filasDeOrdenes(ordenes, centros, HOY);

describe("agregados de la pantalla Órdenes", () => {
  it("el calendario coloca cada orden en su día", () => {
    const semanas = calendarioDelMes(filas, "2026-12");
    expect(semanas).toHaveLength(5);
    expect(semanas[0][0]).toMatchObject({ fecha: "2026-11-30", delMes: false });
    const dias = semanas.flat();
    const enDia = (fecha: string) =>
      dias.find((d) => d.fecha === fecha)?.filas.map((f) => f.orden.id);
    expect(enDia("2026-11-30")).toEqual(["o4"]);
    expect(enDia("2026-12-01")).toEqual(["o1"]);
    expect(enDia("2026-12-15")).toEqual(["o2", "o3"]);
    expect(dias.some((d) => d.filas.some((f) => f.orden.id === "o5"))).toBe(false);
    expect(semanas.at(-1)?.at(-1)).toMatchObject({ fecha: "2027-01-03", delMes: false });
  });

  it("los filtros por centro y estado dejan solo las órdenes que corresponden", () => {
    const porCentro = filtrarOrdenes(filas, { ...FILTRO_INICIAL, centroId: "cmt-2" });
    expect(porCentro.map((f) => f.orden.id)).toEqual(["o2"]);
    const vencidas = filtrarOrdenes(filas, { ...FILTRO_INICIAL, estado: "VENCIDA" });
    expect(vencidas.map((f) => f.orden.id)).toEqual(["o1"]);
    const ambos = filtrarOrdenes(filas, {
      ...FILTRO_INICIAL,
      centroId: "cmt-1",
      estado: "PROGRAMADA",
    });
    expect(ambos.map((f) => f.orden.id)).toEqual(["o5"]);
    expect(filtrarOrdenes(filas, FILTRO_INICIAL)).toHaveLength(5);
  });

  it("agrupa por estado visible y entrega los tres indicadores", () => {
    const columnas = columnasPorEstado(filas);
    expect(columnas.map((c) => [c.id, c.items.length])).toEqual([
      ["PROGRAMADA", 2],
      ["VENCIDA", 1],
      ["EN_PROCESO", 1],
      ["FINALIZADA", 1],
      ["CANCELADA", 0],
    ]);
    expect(indicadoresOrdenes(ordenes, HOY)).toEqual({
      enTaller: 1,
      preventivosSemana: 0,
      vencidos: 1,
    });
  });
});
