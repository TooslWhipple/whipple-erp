import { describe, expect, it } from "vitest";

import { sumarDias } from "@/nucleo/fechas";

import {
  consumosContraNormal,
  cumplimientoDeFases,
  diasSinConsumo,
  esAtipico,
  faseEsperada,
  precioVigente,
  sugerenciaDeCompra,
  sugerenciaDeMaiz,
} from "./alimentacion";
import { unCiclo, unConsumo, unaLista } from "./fixtures";
import type { ListaDePrecio } from "./tipos";

const HOY = "2026-12-07";

/** Un ciclo que va en el día `dia` hoy. */
function cicloEnElDia(dia: number, cambios = unCiclo().cambiosDeFase) {
  return unCiclo({ inicio: sumarDias(HOY, -dia), cambiosDeFase: cambios });
}

describe("fase esperada y consumo contra normal", () => {
  it("el día 14 es adaptación y el 15 desarrollo", () => {
    expect(faseEsperada(14)).toBe("ADAPTACION");
    expect(faseEsperada(15)).toBe("DESARROLLO");
    expect(faseEsperada(74)).toBe("DESARROLLO");
    expect(faseEsperada(75)).toBe("FINALIZACION");
  });

  it("12 kg contra 10 es atípico, 11 no y 11.5 tampoco", () => {
    expect(esAtipico(12, 10)).toBe(true);
    expect(esAtipico(11, 10)).toBe(false);
    expect(esAtipico(11.5, 10)).toBe(false);
    expect(esAtipico(8.4, 10)).toBe(true);
  });

  it("un ciclo en el día 3 da 4 días de consumo, de D0 a D3", () => {
    const ciclo = cicloEnElDia(3);
    const dias = consumosContraNormal(
      ciclo,
      [unConsumo({ fecha: sumarDias(ciclo.inicio, 1), kgPorCabeza: 12 })],
      HOY,
    );
    expect(dias.map((d) => d.etiqueta)).toEqual(["D0", "D1", "D2", "D3"]);
    expect(dias[1]).toMatchObject({ real: 12, normal: 10, atipico: true });
    expect(dias[2]).toMatchObject({ real: null, atipico: false });
  });

  it("un ciclo más grande trae los últimos 7 días, hoy incluido", () => {
    const dias = consumosContraNormal(cicloEnElDia(40), [], HOY);
    expect(dias).toHaveLength(7);
    expect(dias[6].fecha).toBe(HOY);
    expect(dias[0].etiqueta).toBe("D34");
    expect(dias[0].normal).toBe(12);
  });

  it("tres días sin registro en una semana dan 3", () => {
    const ciclo = cicloEnElDia(40);
    const desde = sumarDias(HOY, -6);
    const consumos = [0, 1, 3, 5].map((k) =>
      unConsumo({ id: `cdi-${k}`, fecha: sumarDias(desde, k) }),
    );
    expect(diasSinConsumo(ciclo, consumos, desde, HOY)).toBe(3);
  });
});

describe("cumplimiento de cambio de fórmula", () => {
  it("un cambio a desarrollo en el día 14 es «Cambió»", () => {
    const ciclo = cicloEnElDia(30);
    const [cambio] = cumplimientoDeFases(
      {
        ...ciclo,
        cambiosDeFase: [
          { fase: "DESARROLLO", fecha: sumarDias(ciclo.inicio, 14), responsable: "Ana" },
        ],
      },
      "Turno",
      HOY,
    );
    expect(cambio).toMatchObject({
      estado: "CAMBIO",
      etiqueta: "Cambió",
      tono: "verde",
      hecho: true,
    });
  });

  it("en el día 16 es «2 días tarde» con 14 del plan y 16 reales", () => {
    const ciclo = cicloEnElDia(30);
    const [cambio] = cumplimientoDeFases(
      {
        ...ciclo,
        cambiosDeFase: [
          { fase: "DESARROLLO", fecha: sumarDias(ciclo.inicio, 16), responsable: "Ana" },
        ],
      },
      "Turno",
      HOY,
    );
    expect(cambio).toMatchObject({
      estado: "TARDE",
      etiqueta: "2 días tarde",
      diasDelPlan: 14,
      diasReales: 16,
      retraso: 2,
      tono: "ambar",
      responsable: "Ana",
    });
  });

  it("sin cambio en el día 19 es «No cambió» con el responsable de turno", () => {
    const [cambio] = cumplimientoDeFases(cicloEnElDia(19), "Héctor Lozano", HOY);
    expect(cambio).toMatchObject({
      estado: "NO_CAMBIO",
      etiqueta: "No cambió · resp. turno",
      tono: "rojo",
      hecho: false,
      responsable: "Héctor Lozano",
      fechaDelPlan: sumarDias(HOY, -5),
    });
  });

  it("un pendiente de 1 a 3 días es ámbar y uno en su día exacto no aparece", () => {
    expect(cumplimientoDeFases(cicloEnElDia(16), "Turno", HOY)[0]).toMatchObject({
      estado: "TARDE",
      tono: "ambar",
      hecho: false,
    });
    expect(cumplimientoDeFases(cicloEnElDia(14), "Turno", HOY)).toEqual([]);
  });

  it("con el primero en el día 16 y el segundo en el 76, el segundo da 60 y 60, «Cambió»", () => {
    const ciclo = cicloEnElDia(100);
    const cambios = cumplimientoDeFases(
      {
        ...ciclo,
        cambiosDeFase: [
          { fase: "DESARROLLO", fecha: sumarDias(ciclo.inicio, 16), responsable: "Ana" },
          {
            fase: "FINALIZACION",
            fecha: sumarDias(ciclo.inicio, 76),
            responsable: "Luis",
          },
        ],
      },
      "Turno",
      HOY,
    );
    expect(cambios).toHaveLength(2);
    expect(cambios[1]).toMatchObject({
      fase: "FINALIZACION",
      diasDelPlan: 60,
      diasReales: 60,
      estado: "CAMBIO",
    });
  });

  it("un cambio hecho con más de 3 días de retraso va en rojo", () => {
    const ciclo = cicloEnElDia(30);
    const [cambio] = cumplimientoDeFases(
      {
        ...ciclo,
        cambiosDeFase: [
          { fase: "DESARROLLO", fecha: sumarDias(ciclo.inicio, 19), responsable: "Ana" },
        ],
      },
      "Turno",
      HOY,
    );
    expect(cambio).toMatchObject({
      estado: "TARDE",
      etiqueta: "5 días tarde",
      tono: "rojo",
    });
  });

  it("con el primero pendiente en el día 80 hay un solo registro, el de desarrollo", () => {
    const cambios = cumplimientoDeFases(cicloEnElDia(80), "Turno", HOY);
    expect(cambios).toHaveLength(1);
    expect(cambios[0].fase).toBe("DESARROLLO");
  });
});

describe("listas de precio", () => {
  const LUNES = "2026-12-07";

  function semanas(
    tipo: ListaDePrecio["tipo"],
    precios: number[],
    extra: Partial<ListaDePrecio> = {},
  ) {
    return precios.map((precio, k) =>
      unaLista({
        id: `lpr-${tipo}-${k}`,
        tipo,
        clase: undefined,
        semana: sumarDias(LUNES, -7 * k),
        precioPorKilo: precio,
        ...extra,
      }),
    );
  }

  it("sin listas, el precio vigente es indefinido", () => {
    expect(precioVigente([], { tipo: "MAIZ" }, HOY)).toBeUndefined();
  });

  it("con listas de zona y clase distintas solo toma la que coincide", () => {
    const listas = [
      unaLista({ id: "a", tipo: "COMPRA", zona: "NORTE", clase: "B", precioPorKilo: 60 }),
      unaLista({ id: "b", tipo: "COMPRA", zona: "BAJIO", clase: "C", precioPorKilo: 52 }),
      unaLista({ id: "c", tipo: "COMPRA", zona: "NORTE", clase: "A", precioPorKilo: 64 }),
    ];
    expect(
      precioVigente(listas, { tipo: "COMPRA", zona: "BAJIO", clase: "C" }, HOY),
    ).toBe(52);
    expect(
      precioVigente(listas, { tipo: "COMPRA", zona: "NORTE", clase: "B" }, HOY),
    ).toBe(60);
  });

  it("toma la semana más reciente no posterior a la fecha", () => {
    const listas = semanas("MAIZ", [3.5, 3.4, 3.3]);
    expect(precioVigente(listas, { tipo: "MAIZ" }, HOY)).toBe(3.5);
    expect(precioVigente(listas, { tipo: "MAIZ" }, sumarDias(LUNES, -1))).toBe(3.4);
  });

  it("una compra 3 % arriba del promedio de las 6 anteriores sugiere «Intentar bajar»", () => {
    const listas = semanas("COMPRA", [61.8, 60, 60, 60, 60, 60, 60, 90], {
      zona: "NORTE",
      clase: "B",
    });
    const sugerencia = sugerenciaDeCompra(listas, "NORTE", "B", HOY);
    expect(sugerencia?.promedio).toBe(60);
    expect(sugerencia?.sugerencia).toBe("Intentar bajar");
    expect(sugerencia?.accion).toBe(true);
    const estable = semanas("COMPRA", [61, 60, 60], { zona: "NORTE", clase: "B" });
    expect(sugerenciaDeCompra(estable, "NORTE", "B", HOY)?.sugerencia).toBe("Mantener");
  });

  it("el maíz 4 % abajo del promedio de las 8 anteriores sugiere ventana de compra", () => {
    const listas = semanas("MAIZ", [3.84, 4, 4, 4, 4, 4, 4, 4, 4]);
    expect(sugerenciaDeMaiz(listas, HOY)?.sugerencia).toBe("Ventana de compra sugerida");
    const parejo = semanas("MAIZ", [3.9, 4, 4]);
    expect(sugerenciaDeMaiz(parejo, HOY)?.sugerencia).toBe("Esperar");
  });

  it("sin semanas anteriores no hay promedio y no pide actuar", () => {
    const sugerencia = sugerenciaDeMaiz(semanas("MAIZ", [3.8]), HOY);
    expect(sugerencia?.promedio).toBeUndefined();
    expect(sugerencia?.accion).toBe(false);
    expect(sugerenciaDeMaiz([], HOY)).toBeUndefined();
  });
});
