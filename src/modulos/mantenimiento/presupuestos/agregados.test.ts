import { describe, expect, it } from "vitest";

import { crearAutorizacion, crearOrden } from "../dominio/fixtures";
import type { CentroDeMantenimiento, PresupuestoDeMantenimiento } from "../dominio/tipos";
import { aniosDelSelector, filasPresupuesto, totalesPresupuesto } from "./agregados";

const MOMENTO = "2026-01-01T09:00:00-06:00";
const BASE = { sucursalId: "suc-001", creadoEn: MOMENTO, actualizadoEn: MOMENTO };
const centros: CentroDeMantenimiento[] = [
  { ...BASE, id: "cmt-1", nombre: "Uno", tipo: "GENERAL" },
  { ...BASE, id: "cmt-2", nombre: "Dos", tipo: "OBRA" },
];
const presupuestos: PresupuestoDeMantenimiento[] = [
  { ...BASE, id: "pmt-1", centroId: "cmt-1", anio: 2026, monto: 100_000 },
];

describe("presupuestos por centro", () => {
  it("el presupuesto de un centro suma solo sus órdenes no canceladas y sin autorización PENDIENTE o RECHAZADA", () => {
    const ordenes = [
      crearOrden({ id: "a", costoEstimado: 30_000 }),
      crearOrden({
        id: "b",
        costoEstimado: 99_000,
        costoReal: 20_000,
        estatus: "FINALIZADA",
      }),
      crearOrden({ id: "c", costoEstimado: 50_000, estatus: "CANCELADA" }),
      crearOrden({ id: "d", costoEstimado: 40_000 }),
      crearOrden({ id: "e", costoEstimado: 45_000 }),
      crearOrden({ id: "f", costoEstimado: 15_000, centroId: "cmt-2" }),
    ];
    const autorizaciones = [
      crearAutorizacion({ id: "aut-d", origen: { id: "d", ruta: "", etiqueta: "" } }),
      crearAutorizacion({
        id: "aut-e",
        estado: "RECHAZADA",
        origen: { id: "e", ruta: "", etiqueta: "" },
      }),
    ];
    const filas = filasPresupuesto(centros, presupuestos, ordenes, autorizaciones, 2026);
    expect(filas[0]).toMatchObject({
      centro: { id: "cmt-1" },
      usado: 50_000,
      disponible: 50_000,
      fraccion: 0.5,
      nivel: "NORMAL",
    });
    expect(filas[1]).toEqual({ centro: centros[1], usado: 15_000 });
    expect(totalesPresupuesto(filas)).toEqual({
      monto: 100_000,
      usado: 50_000,
      enAlerta: 0,
      enSobregiro: 0,
    });
  });

  it("ofrece los años con presupuesto, el de hoy y el siguiente", () => {
    expect(aniosDelSelector(presupuestos, "2027-03-01")).toEqual([2028, 2027, 2026]);
  });
});
