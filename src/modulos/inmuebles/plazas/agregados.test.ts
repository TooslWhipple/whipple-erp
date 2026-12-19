import { describe, expect, it } from "vitest";

import { semillaInmuebles } from "../datos/semillas";
import { crearContrato, crearLocal, crearPlaza } from "../dominio/fixtures";
import { ciudadesDe } from "../dominio/ocupacion";
import {
  FILTRO_INICIAL,
  filasEnOperacionPorOcupacion,
  filasPlazas,
  filtrarPlazas,
  indicadoresPlazas,
  plantasConLocales,
} from "./agregados";

const HOY = "2026-12-13";

describe("lista de plazas", () => {
  const { plazas, locales, contratos } = semillaInmuebles(HOY);
  const filas = filasPlazas(plazas, locales, contratos, HOY);

  it("sin filtros cuenta todas las plazas y todos los locales", () => {
    const indicadores = indicadoresPlazas(filtrarPlazas(filas, FILTRO_INICIAL));
    expect(indicadores.plazas).toBe(plazas.length);
    expect(indicadores.locales).toBe(locales.length);
  });

  it("al filtrar por ciudad y estatus los indicadores cuadran con las plazas que quedan", () => {
    const ciudad = "Saltillo";
    expect(ciudadesDe(plazas)).toContain(ciudad);
    const quedan = filtrarPlazas(filas, { ciudad, estatus: "EN_OPERACION" });
    const esperadas = plazas.filter(
      (p) => p.ciudad === ciudad && p.estatus === "EN_OPERACION",
    );
    expect(quedan.map((f) => f.plaza.id)).toEqual(esperadas.map((p) => p.id));

    const ids = new Set(esperadas.map((p) => p.id));
    const suyos = locales.filter((l) => ids.has(l.plazaId));
    const indicadores = indicadoresPlazas(quedan);
    expect(indicadores).toEqual({
      plazas: esperadas.length,
      locales: suyos.length,
      ocupacion: suyos.filter((l) => l.estatus === "OCUPADO").length / suyos.length,
      disponibles: suyos.filter((l) => l.estatus === "DISPONIBLE").length,
    });
  });

  it("la ocupación de la lista ignora las plazas en preventa", () => {
    const enPreventa = filtrarPlazas(filas, { ciudad: "Saltillo", estatus: "PREVENTA" });
    expect(enPreventa).toHaveLength(1);
    expect(indicadoresPlazas(enPreventa).ocupacion).toBe(0);
    expect(enPreventa[0].resumen.rango).toBeNull();
  });
});

describe("plazas en operación por ocupación", () => {
  const { plazas, locales, contratos } = semillaInmuebles(HOY);

  it("deja solo las plazas en operación, de la menos ocupada a la más ocupada", () => {
    const filas = filasEnOperacionPorOcupacion(plazas, locales, contratos, HOY);
    expect(filas.length).toBe(plazas.filter((p) => p.estatus === "EN_OPERACION").length);
    expect(filas.every(({ plaza }) => plaza.estatus === "EN_OPERACION")).toBe(true);
    const fracciones = filas.map((f) => f.resumen.ocupacion);
    expect(fracciones).toEqual(fracciones.toSorted((a, b) => a - b));
    for (const fila of filas) {
      expect(fila.locales.every((l) => l.plazaId === fila.plaza.id)).toBe(true);
    }
    const general = indicadoresPlazas(filas).ocupacion;
    expect(general).toBeGreaterThan(0);
    expect(general).toBeLessThan(1);
  });
});

describe("plano por planta", () => {
  it("cada planta agrupa sus locales con su categoría", () => {
    const plaza = crearPlaza({
      plantas: [
        { id: "pb", nombre: "Planta baja" },
        { id: "pa", nombre: "Planta alta" },
      ],
    });
    const locales = [
      crearLocal({ id: "loc-b", codigo: "B", plantaId: "pb", estatus: "OCUPADO" }),
      crearLocal({ id: "loc-a", codigo: "A", plantaId: "pb" }),
      crearLocal({ id: "loc-c", codigo: "C", plantaId: "pa", estatus: "PREVENTA" }),
      crearLocal({ id: "loc-x", codigo: "X", plazaId: "otra", plantaId: "pb" }),
    ];
    const contratos = [crearContrato({ localId: "loc-b", fin: "2027-01-20" })];
    const plantas = plantasConLocales(plaza, locales, contratos, HOY);
    expect(
      plantas.map((p) => [p.planta.id, p.locales.map((l) => [l.local.id, l.categoria])]),
    ).toEqual([
      [
        "pb",
        [
          ["loc-a", "DISPONIBLE"],
          ["loc-b", "POR_VENCER"],
        ],
      ],
      ["pa", [["loc-c", "PREVENTA"]]],
    ]);
    expect(plantas[0].alto).toBe(124);
  });

  it("la protagonista de la semilla tiene sus dos plantas completas", () => {
    const { plazas, locales, contratos } = semillaInmuebles(HOY);
    const protagonista = plazas[0];
    const plantas = plantasConLocales(protagonista, locales, contratos, HOY);
    expect(plantas.map((p) => p.locales.length)).toEqual([40, 18]);
  });
});
