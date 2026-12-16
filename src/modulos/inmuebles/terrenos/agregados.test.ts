import { describe, expect, it } from "vitest";

import { cuadriculaDe, filasDesarrollos, indicadoresTerrenos } from "./agregados";
import { ESTADOS_LOTE, claveDeLote } from "./dominio/lotes";
import { crearDesarrollo, crearLote } from "./dominio/fixtures";

describe("cuadrícula de la lotificación", () => {
  it("la de 7 manzanas por 12 lotes sale de agrupar sus lotes, tiene 84 celdas y su conteo cuadra", () => {
    const lotes = Array.from({ length: 7 }, (_, m) =>
      Array.from({ length: 12 }, (_, n) =>
        crearLote({
          id: `lot-${m}-${n}`,
          manzana: m + 1,
          numero: n + 1,
          clave: claveDeLote(m + 1, n + 1),
          estado: ESTADOS_LOTE[(m + n) % ESTADOS_LOTE.length],
        }),
      ),
    )
      .flat()
      .reverse();
    const cuadricula = cuadriculaDe(lotes);
    expect(cuadricula.manzanas.map((m) => m.manzana)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(cuadricula.manzanas[2].lotes[6].clave).toBe("M3-L7");
    expect(cuadricula.columnas).toBe(12);
    expect(cuadricula.celdas).toBe(84);
    expect(Object.values(cuadricula.conteo).reduce((s, n) => s + n, 0)).toBe(84);
    expect(cuadricula.conteo).toEqual({
      DISPONIBLE: 21,
      APARTADO: 21,
      VENDIDO: 21,
      ESCRITURADO: 21,
    });
  });
});

describe("desarrollos", () => {
  it("suman los lotes y el valor de cada desarrollo y cuentan los atrasados", () => {
    const atrasado = crearDesarrollo({
      id: "des-2",
      avancePct: 5,
      fechaObjetivo: "2026-06-01",
    });
    const filas = filasDesarrollos(
      [crearDesarrollo({ avancePct: 95 }), atrasado],
      [crearLote({ estado: "VENDIDO" }), crearLote({ id: "lot-2" })],
      [{ id: "usr-009", nombre: "Claudia" }],
      "2026-12-13",
    );
    expect(filas[0]).toMatchObject({ lotes: 2, responsable: "Claudia" });
    expect(indicadoresTerrenos(filas)).toEqual({
      desarrollos: 2,
      atrasados: 1,
      lotesDisponibles: 1,
      valorVendido: 800_000,
    });
  });
});
