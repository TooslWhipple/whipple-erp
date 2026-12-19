import { describe, expect, it } from "vitest";

import { semillaInmuebles } from "../datos/semillas";
import { crearCambio, crearContrato, crearLocal, crearPlaza } from "../dominio/fixtures";
import {
  RESUELTO_AUTOMATICO,
  filasCambiosPendientes,
  filasCambiosResueltos,
  filasPlazasReglas,
  reportePrecios,
  resumenReporte,
} from "./agregados";

const HOY = "2026-12-13";

describe("reporte de precios contra mínimo", () => {
  const plaza = crearPlaza();
  const locales = [
    crearLocal({
      id: "loc-a",
      estatus: "OCUPADO",
      precioVigente: 12_000,
      precioMinimo: 10_000,
    }),
    crearLocal({
      id: "loc-b",
      estatus: "OCUPADO",
      precioVigente: 11_000,
      precioMinimo: 10_000,
    }),
    crearLocal({ id: "loc-c", precioVigente: 10_000, precioMinimo: 9_000 }),
    crearLocal({ id: "loc-d", estatus: "PREVENTA", precioVigente: 99_000 }),
  ];
  const contratos = [
    crearContrato({ id: "ctr-a", localId: "loc-a", rentaMensual: 11_000 }),
    crearContrato({ id: "ctr-b", localId: "loc-b", rentaMensual: 9_800 }),
  ];

  it("da precio, mínimo y renta promedio, margen y locales ajustados por plaza", () => {
    const [fila] = reportePrecios([plaza], locales, contratos, HOY);
    expect(fila).toMatchObject({
      locales: 3,
      rentados: 2,
      precioPromedio: 11_000,
      minimoPromedio: (10_000 + 10_000 + 9_000) / 3,
      rentaPromedio: 10_400,
      ajustados: 1,
    });
    // El margen de la plaza es el promedio de los márgenes de sus rentados: (10% − 2%) / 2.
    expect(fila.margen).toBeCloseTo(0.04);
    expect(fila.detalle.map((d) => [d.local.id, d.rango])).toEqual([
      ["loc-b", "BAJO_MINIMO"],
      ["loc-a", "MAS_10"],
    ]);
  });

  it("omite plazas en preventa y plazas sin rentados, y ordena por margen", () => {
    const preventa = crearPlaza({ id: "plz-2", estatus: "PREVENTA" });
    const sinRentados = crearPlaza({ id: "plz-3" });
    const libre = crearLocal({ id: "loc-x", plazaId: "plz-3" });
    expect(
      reportePrecios(
        [preventa, sinRentados, plaza],
        [...locales, libre],
        contratos,
        HOY,
      ).map((f) => f.plaza.id),
    ).toEqual(["plz-1"]);
  });

  it("con la semilla, el conteo coincide con sus locales y los márgenes varían", () => {
    const semilla = semillaInmuebles(HOY);
    const filas = reportePrecios(semilla.plazas, semilla.locales, semilla.contratos, HOY);
    expect(filas).toHaveLength(10);
    for (const fila of filas) {
      expect(fila.locales).toBe(
        semilla.locales.filter((l) => l.plazaId === fila.plaza.id).length,
      );
      expect(fila.margen).toBeCloseTo(
        fila.detalle.reduce((s, d) => s + d.margen, 0) / fila.detalle.length,
      );
    }
    expect(filas.map((f) => f.margen)).toEqual(
      filas.map((f) => f.margen).toSorted((a, b) => a - b),
    );
    expect(filas.at(-1)?.margen ?? 0).toBeGreaterThan((filas[0]?.margen ?? 0) + 0.05);
    expect(resumenReporte(filas).ajustados).toBeGreaterThan(0);
  });
});

describe("cambios pendientes y reglas por plaza", () => {
  it("solo los pendientes, con su local y su plaza", () => {
    const filas = filasCambiosPendientes(
      [crearCambio(), crearCambio({ id: "cdp-2", estado: "APROBADO" })],
      [crearLocal()],
      [crearPlaza()],
    );
    expect(filas.map((f) => f.cambio.id)).toEqual(["cdp-1"]);
  });

  it("el historial lista solo los resueltos, del más reciente al más antiguo, con quien resolvió", () => {
    const filas = filasCambiosResueltos(
      [
        crearCambio(),
        crearCambio({
          id: "cdp-2",
          estado: "APROBADO",
          resueltoPor: "sistema",
          actualizadoEn: "2026-01-01T06:00:00-06:00",
        }),
        crearCambio({
          id: "cdp-3",
          estado: "RECHAZADO",
          resueltoPor: "usr-001",
          comentario: "Esperar a la renovación",
          actualizadoEn: "2026-12-10T10:00:00-06:00",
        }),
        crearCambio({
          id: "cdp-4",
          estado: "APROBADO",
          resueltoPor: "usr-003",
          actualizadoEn: "2026-06-15T10:00:00-06:00",
        }),
        crearCambio({ id: "cdp-5", estado: "APROBADO", localId: "loc-otro" }),
      ],
      [crearLocal()],
      [crearPlaza()],
      new Map([["usr-001", "Director General"]]),
    );
    expect(filas.map((f) => [f.cambio.id, f.resolvio])).toEqual([
      ["cdp-3", "Director General"],
      ["cdp-4", "usr-003"],
      ["cdp-2", RESUELTO_AUTOMATICO],
    ]);
    expect(filas[0].cambio.comentario).toBe("Esperar a la renovación");
  });

  it("con la semilla el historial trae cambios automáticos y los aprobados por una persona", () => {
    const { plazas, locales, cambios } = semillaInmuebles(HOY);
    const filas = filasCambiosResueltos(cambios, locales, plazas, new Map());
    expect(filas.length).toBeGreaterThan(0);
    expect(filas.every((f) => f.cambio.estado !== "PENDIENTE")).toBe(true);
    expect(filas.some((f) => f.resolvio === RESUELTO_AUTOMATICO)).toBe(true);
    expect(filas.some((f) => f.resolvio !== RESUELTO_AUTOMATICO)).toBe(true);
  });

  it("cumplimiento real contra la meta y conteo de reglas heredadas y propias", () => {
    const locales = [
      crearLocal({ id: "loc-a", estatus: "OCUPADO", rentaPlaneada: 10_000 }),
      crearLocal({ id: "loc-b", origenRegla: "PERSONALIZADA" }),
    ];
    const [fila] = filasPlazasReglas(
      [crearPlaza({ metaCumplimientoPct: 98 })],
      locales,
      [crearContrato({ localId: "loc-a", rentaMensual: 9_700 })],
      HOY,
    );
    expect(fila.cumplimiento.cumplimientoPct).toBeCloseTo(97);
    expect(fila).toMatchObject({ heredan: 1, propias: 1, enMeta: false });
  });
});
