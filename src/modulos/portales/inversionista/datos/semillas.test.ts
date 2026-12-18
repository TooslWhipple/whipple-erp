import { describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { estadoDeCuentaTrimestral, resumenDelInversionista } from "../dominio/posicion";
import { leerDatosDelPortalInversionista } from "./lectura";
import {
  semillaCompromisos,
  semillaFondos,
  semillaInversionistas,
  semillaMovimientosDeCapital,
  semillaReportesDeFondo,
} from "./semillas";

const FECHAS = ["2026-12-07", "2026-12-31", "2027-01-05"];

describe.each(FECHAS)("semillas de inversionistas sembradas el %s", (hoy) => {
  const inversionistas = semillaInversionistas(hoy);
  const fondos = semillaFondos(hoy);
  const compromisos = semillaCompromisos(hoy);
  const movimientos = semillaMovimientosDeCapital(hoy);
  const reportes = semillaReportesDeFondo(hoy);

  it("cada colección trae 300 filas o menos", () => {
    for (const coleccion of [
      inversionistas,
      fondos,
      compromisos,
      movimientos,
      reportes,
    ]) {
      expect(coleccion.length).toBeLessThanOrEqual(300);
    }
    expect(movimientos.length).toBeLessThanOrEqual(150);
    expect(inversionistas).toHaveLength(8);
    expect(fondos).toHaveLength(3);
  });

  it("hay 8 reportes por fondo, todos con corte igual o anterior a hoy", () => {
    for (const fondo of fondos) {
      const delFondo = reportes.filter((r) => r.fondoId === fondo.id);
      expect(delFondo).toHaveLength(8);
      expect(new Set(delFondo.map((r) => r.trimestre)).size).toBe(8);
    }
    for (const reporte of reportes) {
      expect(reporte.fechaDeCorte <= hoy).toBe(true);
    }
  });

  it("ningún movimiento es posterior al último corte ni anterior al primer trimestre", () => {
    const cortes = reportes.map((r) => r.fechaDeCorte).sort();
    for (const movimiento of movimientos) {
      expect(movimiento.fecha <= cortes[cortes.length - 1]).toBe(true);
      expect(movimiento.fecha >= fondos[0].fechaDeInicio).toBe(true);
    }
  });

  it("inv-0001 existe y tiene compromisos en dos fondos", () => {
    expect(inversionistas.some((i) => i.id === "inv-0001")).toBe(true);
    const fondosDeInv = new Set(
      compromisos.filter((c) => c.inversionistaId === "inv-0001").map((c) => c.fondoId),
    );
    expect(fondosDeInv.size).toBe(2);
  });

  it("el valor actual de inv-0001 coincide con la suma de los valores finales de sus últimos estados de cuenta", async () => {
    prepararDatosDePrueba({ hoy });
    const datos = await leerDatosDelPortalInversionista("inv-0001", hoy);
    const ultimos = datos.fondos.map((fondo) => {
      const ultimo = datos.reportes
        .filter((r) => r.fondoId === fondo.id)
        .map((r) => r.trimestre)
        .sort()
        .pop()!;
      return estadoDeCuentaTrimestral(fondo.id, ultimo, datos).valorFinal;
    });
    expect(resumenDelInversionista(datos).valorActual).toBeCloseTo(
      ultimos.reduce((a, b) => a + b, 0),
      2,
    );
  });

  it("ninguna aportación hace negativo lo por llamar y todo movimiento apunta a un compromiso", () => {
    for (const compromiso of compromisos) {
      const aportado = movimientos
        .filter(
          (m) =>
            m.tipo === "APORTACION" &&
            m.inversionistaId === compromiso.inversionistaId &&
            m.fondoId === compromiso.fondoId,
        )
        .reduce((total, m) => total + m.monto, 0);
      expect(aportado).toBeLessThanOrEqual(compromiso.montoComprometido);
    }
    for (const movimiento of movimientos) {
      expect(
        compromisos.some(
          (c) =>
            c.inversionistaId === movimiento.inversionistaId &&
            c.fondoId === movimiento.fondoId,
        ),
      ).toBe(true);
    }
  });

  it("el múltiplo de cada inversionista está entre 1.05 y 1.6", async () => {
    prepararDatosDePrueba({ hoy });
    for (const inversionista of inversionistas) {
      const datos = await leerDatosDelPortalInversionista(inversionista.id, hoy);
      const multiplo = resumenDelInversionista(datos).multiplo;
      expect(multiplo).not.toBeNull();
      expect(multiplo!).toBeGreaterThanOrEqual(1.05);
      expect(multiplo!).toBeLessThanOrEqual(1.6);
    }
  });

  it("hay al menos un compromiso con capital por llamar", async () => {
    prepararDatosDePrueba({ hoy });
    const datos = await leerDatosDelPortalInversionista("inv-0001", hoy);
    expect(resumenDelInversionista(datos).porLlamar).toBeGreaterThan(0);
  });
});
