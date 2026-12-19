import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumar } from "@/nucleo/dinero";

import { CLIENTE_GENERADOR_DEMO_ID } from "../datos/demo";
import { leerTableroDeRecoleccion } from "../datos/lectura";
import {
  ENCABEZADOS_CSV,
  csvDelReporte,
  nombreDelCsv,
  resumenDeReporte,
} from "./reporte";

const HOY = "2026-12-07";
const CLIENTE = {
  id: CLIENTE_GENERADOR_DEMO_ID,
  nombre: "Grupo Industrial Valle Oriente",
};
const MES = "2026-11";

describe("reporte del mes", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("los totales del reporte coinciden con los indicadores del mes", async () => {
    const tablero = await leerTableroDeRecoleccion(CLIENTE_GENERADOR_DEMO_ID, MES, HOY);
    const resumen = resumenDeReporte(CLIENTE, MES, tablero);
    expect(resumen.kg).toBe(tablero.indicadores.kg);
    expect(resumen.kg).toBeGreaterThan(0);
    expect(sumar(resumen.servicios.map((s) => s.kg))).toBe(tablero.indicadores.kg);
    expect(sumar(resumen.porTipo.map((t) => t.kg))).toBe(tablero.indicadores.kg);
    expect(resumen.co2eKg).toBe(tablero.indicadores.co2eKg);
    const fechas = resumen.servicios.map((s) => s.fecha);
    expect([...fechas].sort()).toEqual(fechas);
  });

  it("el CSV trae el encabezado y una fila por servicio y tipo", async () => {
    const tablero = await leerTableroDeRecoleccion(CLIENTE_GENERADOR_DEMO_ID, MES, HOY);
    const resumen = resumenDeReporte(CLIENTE, MES, tablero);
    const lineas = csvDelReporte(resumen).split("\r\n");
    expect(lineas[0]).toBe(ENCABEZADOS_CSV.join(","));
    const partidas = resumen.servicios.flatMap((s) => s.partidas);
    expect(lineas).toHaveLength(1 + partidas.length);
    const kgCsv = lineas.slice(1).map((l) => Number(l.split(",")[4]));
    expect(sumar(kgCsv)).toBe(resumen.kg);
    expect(lineas[1].split(",")[0]).toBe(resumen.servicios[0].folio);
  });

  it("el CSV se nombra con el cliente y el mes", async () => {
    const tablero = await leerTableroDeRecoleccion(CLIENTE_GENERADOR_DEMO_ID, MES, HOY);
    expect(nombreDelCsv(resumenDeReporte(CLIENTE, MES, tablero))).toBe(
      `recoleccion-${CLIENTE_GENERADOR_DEMO_ID}-${MES}.csv`,
    );
  });

  it("un mes sin servicios da un reporte vacío con ceros", async () => {
    const tablero = await leerTableroDeRecoleccion(
      CLIENTE_GENERADOR_DEMO_ID,
      "2026-01",
      HOY,
    );
    const resumen = resumenDeReporte(CLIENTE, "2026-01", tablero);
    expect(resumen).toMatchObject({
      kg: 0,
      toneladas: 0,
      co2eKg: 0,
      porTipo: [],
      servicios: [],
    });
    expect(csvDelReporte(resumen)).toBe(ENCABEZADOS_CSV.join(","));
  });
});
