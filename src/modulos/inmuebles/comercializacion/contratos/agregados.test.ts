import { describe, expect, it } from "vitest";

import { crearContrato, crearLocal, crearPlaza } from "../../dominio/fixtures";
import {
  conteosPorEstado,
  filasContratos,
  filtrarContratos,
  indicadoresContratos,
} from "./agregados";

const HOY = "2026-12-13";

describe("indicadores de contratos", () => {
  it("cuentan por estado visible y suman la renta solo de los vigentes que ya iniciaron", () => {
    const locales = [
      crearLocal({ id: "loc-1" }),
      crearLocal({ id: "loc-2" }),
      crearLocal({ id: "loc-3" }),
    ];
    const contratos = [
      // Vigente lejos de vencer.
      crearContrato({
        id: "a",
        localId: "loc-1",
        rentaMensual: 10_000,
        fin: "2028-12-31",
      }),
      // Vigente por vencer.
      crearContrato({
        id: "b",
        localId: "loc-2",
        rentaMensual: 20_000,
        fin: "2027-01-31",
      }),
      // Por iniciar: no suma.
      crearContrato({
        id: "c",
        localId: "loc-3",
        rentaMensual: 40_000,
        inicio: "2027-01-01",
        fin: "2029-12-31",
      }),
      // En firma.
      crearContrato({
        id: "d",
        localId: "loc-3",
        estado: "EN_FIRMA",
        rentaMensual: 80_000,
      }),
    ];
    const filas = filasContratos(contratos, locales, [crearPlaza()], [], HOY);
    expect(filas.map((f) => f.estado)).toEqual([
      "VIGENTE",
      "POR_VENCER",
      "POR_INICIAR",
      "EN_FIRMA",
    ]);
    expect(indicadoresContratos(filas)).toEqual({
      vigentes: 2,
      vencidosSinRenovar: 0,
      porVencer: 1,
      enFirma: 1,
      rentaVigente: 30_000,
    });
    expect(
      filtrarContratos(filas, { estado: "EN_FIRMA", plazaId: "plz-1" }),
    ).toHaveLength(1);
  });

  it("el anterior renovado no se suma dos veces: rige su renovación", () => {
    const anterior = crearContrato({ id: "a", rentaMensual: 10_000, fin: "2026-11-30" });
    const renovacion = crearContrato({
      id: "b",
      rentaMensual: 11_000,
      inicio: "2026-12-01",
      fin: "2029-12-01",
      contratoAnteriorId: "a",
    });
    const filas = filasContratos(
      [anterior, renovacion],
      [crearLocal()],
      [crearPlaza()],
      [],
      HOY,
    );
    expect(filas.map((f) => f.estado)).toEqual(["RENOVADO", "VIGENTE"]);
    expect(indicadoresContratos(filas).rentaVigente).toBe(11_000);
  });
});

describe("indicador de vigentes frente a las pestañas", () => {
  it("es igual a Vigente y Por vencer más los vencidos sin renovar que su subtexto declara", () => {
    const locales = [
      crearLocal({ id: "loc-1" }),
      crearLocal({ id: "loc-2" }),
      crearLocal({ id: "loc-3" }),
    ];
    const contratos = [
      crearContrato({ id: "a", localId: "loc-1", fin: "2028-12-31" }),
      crearContrato({ id: "b", localId: "loc-2", fin: "2027-01-31" }),
      // Venció y nadie lo renovó: sigue rigiendo su local.
      crearContrato({
        id: "c",
        localId: "loc-3",
        inicio: "2024-01-01",
        fin: "2026-06-30",
      }),
    ];
    const filas = filasContratos(contratos, locales, [crearPlaza()], [], HOY);
    const conteos = conteosPorEstado(filas);
    const indicadores = indicadoresContratos(filas);
    expect(indicadores.vencidosSinRenovar).toBe(1);
    expect(indicadores.vigentes).toBe(
      conteos.VIGENTE + conteos.POR_VENCER + indicadores.vencidosSinRenovar,
    );
  });
});
