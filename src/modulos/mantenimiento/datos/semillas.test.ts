import { describe, expect, it } from "vitest";

import type { Autorizacion } from "@/nucleo/autorizaciones";
import { anioDe, diasEntre } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { ESTATUS_ACTIVO, estaEnTaller } from "../dominio/activos";
import {
  consumoDelCentro,
  excedenteDeOrden,
  nivelPresupuesto,
  presupuestoDe,
} from "../dominio/presupuesto";
import { planesPorGenerar } from "../dominio/preventivo";
import { ingresoAbierto } from "../dominio/talleres";
import {
  CENTRO_DEMO_ID,
  IMPORTE_SOBREGIRO_DEMO,
  ORDEN_DEMO_ID,
  SUCURSAL_DEMO,
  autorizacionesDemo,
  folioOrdenDemo,
} from "./demo";
import { semillaMantenimiento } from "./semillas";

const HOY = "2026-12-13";
const FECHAS: readonly FechaISO[] = ["2026-01-01", "2026-06-30", "2026-12-31", HOY];

/** Las autorizaciones de demostración como las deja el núcleo, con id y fechas. */
function autorizacionesSembradas(hoy: FechaISO): Autorizacion[] {
  return autorizacionesDemo(hoy).map((semilla, i) => ({
    ...semilla,
    id: `aut-${i + 1}`,
    folio: `AUT-${anioDe(hoy)}-000${i + 1}`,
    creadoEn: `${hoy}T09:00:00-06:00`,
    actualizadoEn: `${hoy}T09:00:00-06:00`,
  }));
}

describe("semilla de mantenimiento", () => {
  const datos = semillaMantenimiento(HOY);
  const { tipos, sedes, activos, ingresos, centros, presupuestos, planes, ordenes } =
    datos;

  it("es determinista, cabe en el tope de filas y no repite ids", () => {
    expect(semillaMantenimiento("2026-12-13")).toEqual(datos);
    for (const coleccion of Object.values(datos)) {
      expect(coleccion.length).toBeLessThanOrEqual(300);
      expect(new Set(coleccion.map((fila: { id: string }) => fila.id)).size).toBe(
        coleccion.length,
      );
    }
  });

  it("siembra 8 tipos (dos armables de tres componentes), 6 talleres y 3 almacenes", () => {
    expect(tipos).toHaveLength(8);
    expect(tipos.filter((t) => t.componentes.length === 3)).toHaveLength(2);
    expect(tipos.every((t) => !("sucursalId" in t))).toBe(true);
    expect(sedes.filter((s) => s.tipo === "TALLER")).toHaveLength(6);
    expect(sedes.filter((s) => s.tipo === "ALMACEN")).toHaveLength(3);
    for (const sucursalId of ["suc-001", "suc-002"]) {
      expect(sedes.some((s) => s.sucursalId === sucursalId && s.tipo === "ALMACEN")).toBe(
        true,
      );
    }
  });

  it("entre 260 y 290 activos con los cinco estatus, coherentes con su ubicación", () => {
    expect(activos.length).toBeGreaterThanOrEqual(260);
    expect(activos.length).toBeLessThanOrEqual(290);
    expect(new Set(activos.map((a) => a.estatus))).toEqual(new Set(ESTATUS_ACTIVO));
    expect(new Set(activos.map((a) => a.serie)).size).toBe(activos.length);
    for (const activo of activos) {
      const tipo = activo.ubicacion.tipo;
      if (activo.estatus === "OPERANDO") expect(["CLIENTE", "OBRA"]).toContain(tipo);
      if (activo.estatus === "DISPONIBLE") expect(tipo).toBe("ALMACEN");
      if (estaEnTaller(activo)) expect(tipo).toBe("TALLER");
    }
  });

  it("cada activo en taller tiene su ingreso abierto, con antigüedades a ambos lados de 30 y 60 días", () => {
    expect(ingresos.length).toBeGreaterThanOrEqual(45);
    expect(ingresos.length).toBeLessThanOrEqual(75);
    const enTaller = activos.filter(estaEnTaller);
    for (const activo of enTaller) {
      const ingreso = ingresoAbierto(activo.id, ingresos);
      expect(ingreso?.sedeId, activo.serie).toBe(activo.ubicacion.id);
      if (activo.estatus === "EN_TALLER") expect(ingreso?.ordenId).toBeDefined();
    }
    const abiertos = ingresos.filter((i) => i.fechaSalida === undefined);
    expect(abiertos).toHaveLength(enTaller.length);
    const dias = abiertos.map((i) => diasEntre(i.fechaEntrada, HOY));
    expect(dias.some((d) => d <= 30)).toBe(true);
    expect(dias.some((d) => d > 30 && d <= 60)).toBe(true);
    expect(dias.some((d) => d > 60)).toBe(true);
  });

  it("un centro por proyecto, uno por taller y uno general por sucursal, todos con presupuesto del año", () => {
    expect(centros.filter((c) => c.tipo === "TALLER")).toHaveLength(6);
    expect(centros.filter((c) => c.tipo === "GENERAL")).toHaveLength(2);
    expect(centros.filter((c) => c.tipo === "OBRA").length).toBeGreaterThan(0);
    for (const centro of centros) {
      expect(presupuestoDe(centro.id, 2026, presupuestos), centro.nombre).toBeDefined();
    }
  });

  it("15 planes y unas 120 órdenes en todos los estados, con evidencia de catálogo", () => {
    expect(planes).toHaveLength(15);
    expect(ordenes.length).toBeGreaterThanOrEqual(100);
    expect(ordenes.length).toBeLessThanOrEqual(140);
    expect(new Set(ordenes.map((o) => o.estatus))).toEqual(
      new Set(["PROGRAMADA", "EN_PROCESO", "FINALIZADA", "CANCELADA"]),
    );
    for (const orden of ordenes.filter((o) => o.estatus === "FINALIZADA")) {
      expect(orden.evidenciaDespues.length, orden.folio).toBeGreaterThan(0);
      expect(orden.costoReal, orden.folio).toBeDefined();
    }
    expect(ordenes.filter((o) => o.facturaSatId !== undefined)).toHaveLength(2);
  });

  it("la autorización de demo.ts coincide con la orden sembrada y está PENDIENTE", () => {
    const [autorizacion] = autorizacionesSembradas(HOY);
    const orden = ordenes.find((o) => o.id === ORDEN_DEMO_ID);
    expect(orden?.centroId).toBe(CENTRO_DEMO_ID);
    expect(orden?.folio).toBe(folioOrdenDemo(HOY));
    expect(autorizacion.origen.id).toBe(ORDEN_DEMO_ID);
    expect(autorizacion.sucursalId).toBe(orden?.sucursalId);
    expect(autorizacion.sucursalId).toBe(SUCURSAL_DEMO);
    expect(autorizacion.estado).toBe("PENDIENTE");
    expect(autorizacion.solicitadaPor).toBe("usr-015");
    expect(autorizacion.origen.ruta).toBe(`/mantenimiento/ordenes?id=${ORDEN_DEMO_ID}`);
    if (!orden) throw new Error("Falta la orden de demostración.");
    const excedente = excedenteDeOrden(orden, ordenes, presupuestos, [autorizacion]);
    expect(excedente).toBeGreaterThan(0);
    expect(autorizacion.importe).toBe(excedente);
    expect(autorizacion.importe).toBe(IMPORTE_SOBREGIRO_DEMO);
  });

  it("cada plan activo que toca el mes en curso tiene su orden", () => {
    for (const fecha of FECHAS) {
      const semilla = semillaMantenimiento(fecha);
      expect(planesPorGenerar(semilla.planes, semilla.ordenes, fecha), fecha).toEqual([]);
    }
  });

  it("las órdenes caen en el año de hoy y el nivel de cada centro no depende de la fecha", () => {
    const niveles = FECHAS.map((fecha) => {
      const semilla = semillaMantenimiento(fecha);
      const autorizaciones = autorizacionesSembradas(fecha);
      const anio = anioDe(fecha);
      for (const orden of semilla.ordenes) {
        expect(anioDe(orden.fechaProgramada), `${fecha} ${orden.folio}`).toBe(anio);
      }
      return new Map(
        semilla.centros.map((centro) => {
          const presupuesto = presupuestoDe(centro.id, anio, semilla.presupuestos);
          if (!presupuesto) throw new Error(`Centro sin presupuesto: ${centro.id}`);
          const consumo = consumoDelCentro(
            centro.id,
            anio,
            semilla.ordenes,
            autorizaciones,
          );
          return [centro.id, nivelPresupuesto(presupuesto.monto, consumo)];
        }),
      );
    });
    for (const nivel of niveles) {
      expect(nivel).toEqual(niveles[0]);
    }
    const conteo = (n: string) => [...niveles[0].values()].filter((v) => v === n).length;
    expect(niveles[0].get(CENTRO_DEMO_ID)).toBe("ALERTA");
    expect(conteo("ALERTA")).toBe(1);
    expect(conteo("SOBREGIRO")).toBe(1);
  });

  it("el excedente del centro en sobregiro es el mismo el 1 de enero, a mitad de año y el 31 de diciembre", () => {
    const excedentes = FECHAS.slice(0, 3).map((fecha) => {
      const semilla = semillaMantenimiento(fecha);
      const anio = anioDe(fecha);
      const autorizaciones = autorizacionesSembradas(fecha);
      const enSobregiro = semilla.centros.flatMap((centro) => {
        const presupuesto = presupuestoDe(centro.id, anio, semilla.presupuestos);
        if (!presupuesto) return [];
        const consumo = consumoDelCentro(
          centro.id,
          anio,
          semilla.ordenes,
          autorizaciones,
        );
        return consumo > presupuesto.monto ? [consumo - presupuesto.monto] : [];
      });
      expect(enSobregiro, fecha).toHaveLength(1);
      return enSobregiro[0];
    });
    expect(excedentes[0]).toBeGreaterThan(0);
    expect(excedentes).toEqual([excedentes[0], excedentes[0], excedentes[0]]);
  });
});
