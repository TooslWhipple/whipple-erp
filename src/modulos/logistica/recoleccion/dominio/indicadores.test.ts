import { describe, expect, it } from "vitest";

import { crearServicio, hito, recolectado } from "./fixtures";
import {
  acumuladoPorDia,
  barrasPorDia,
  distribucionPorTipo,
  fechaDeRecoleccion,
  indicadoresDelMes,
  mesesDisponibles,
  serviciosRecolectadosDelMes,
} from "./indicadores";

describe("mes de una recolección", () => {
  it("cuenta en el mes de su hito RECOLECTADO, no en el de su fecha programada", () => {
    const delVeintiocho = recolectado("a", "2026-01-28", [{ tipo: "carton", kg: 100 }]);
    const programadoEnEnero = recolectado(
      "b",
      "2026-02-01",
      [{ tipo: "carton", kg: 40 }],
      {
        fecha: "2026-01-31",
      },
    );
    const servicios = [delVeintiocho, programadoEnEnero];
    expect(serviciosRecolectadosDelMes(servicios, "2026-01").map((s) => s.id)).toEqual([
      "a",
    ]);
    expect(serviciosRecolectadosDelMes(servicios, "2026-02").map((s) => s.id)).toEqual([
      "b",
    ]);
    expect(fechaDeRecoleccion(programadoEnEnero)).toBe("2026-02-01");
  });

  it("un servicio sin recolectar o cancelado no pesa", () => {
    const servicios = [
      crearServicio({ id: "p", fecha: "2026-01-10" }),
      crearServicio({ id: "c", fecha: "2026-01-11", estado: "CANCELADO" }),
      recolectado("r", "2026-01-12", [{ tipo: "basura", kg: 80 }]),
    ];
    expect(indicadoresDelMes(servicios, "2026-01", "2026-01-31").kg).toBe(80);
    expect(fechaDeRecoleccion(servicios[0])).toBeUndefined();
  });
});

describe("indicadoresDelMes", () => {
  it("da kilos, toneladas y CO2e del mes", () => {
    const servicios = [
      recolectado("a", "2026-03-02", [
        { tipo: "carton", kg: 1000 },
        { tipo: "plastico", kg: 500 },
      ]),
      recolectado("b", "2026-03-09", [{ tipo: "madera", kg: 300 }]),
    ];
    const indicadores = indicadoresDelMes(servicios, "2026-03", "2026-03-20");
    expect(indicadores.kg).toBe(1800);
    expect(indicadores.toneladas).toBe(1.8);
    expect(indicadores.co2eKg).toBe(1000 * 0.23 + 500 * 0.28 + 300 * 0.24);
  });

  it("el mes en curso a mitad de mes se compara con el mes anterior hasta el mismo día", () => {
    const servicios = [
      recolectado("a", "2026-03-10", [{ tipo: "carton", kg: 100 }]),
      recolectado("b", "2026-02-10", [{ tipo: "carton", kg: 50 }]),
      recolectado("c", "2026-02-20", [{ tipo: "carton", kg: 500 }]),
    ];
    expect(indicadoresDelMes(servicios, "2026-03", "2026-03-15").variacion).toBe(1);
  });

  it("un mes cerrado se compara completo con el anterior completo", () => {
    const servicios = [
      recolectado("a", "2026-02-10", [{ tipo: "carton", kg: 50 }]),
      recolectado("b", "2026-02-27", [{ tipo: "carton", kg: 500 }]),
      recolectado("c", "2026-01-05", [{ tipo: "carton", kg: 275 }]),
      recolectado("d", "2026-01-31", [{ tipo: "carton", kg: 0 }]),
      recolectado("e", "2026-03-01", [{ tipo: "carton", kg: 999 }]),
    ];
    expect(indicadoresDelMes(servicios, "2026-02", "2026-03-15").variacion).toBe(1);
  });

  it("el 31 de marzo contra febrero llega al 28", () => {
    const servicios = [
      recolectado("a", "2026-03-31", [{ tipo: "carton", kg: 200 }]),
      recolectado("b", "2026-02-28", [{ tipo: "carton", kg: 100 }]),
    ];
    expect(indicadoresDelMes(servicios, "2026-03", "2026-03-31").variacion).toBe(1);
  });

  it("el 31 de marzo de un año bisiesto llega al 29 de febrero", () => {
    const servicios = [
      recolectado("a", "2028-03-31", [{ tipo: "carton", kg: 200 }]),
      recolectado("b", "2028-02-29", [{ tipo: "carton", kg: 100 }]),
    ];
    expect(indicadoresDelMes(servicios, "2028-03", "2028-03-31").variacion).toBe(1);
  });

  it("sin kilos el mes anterior no hay variación", () => {
    const servicios = [recolectado("a", "2026-03-05", [{ tipo: "carton", kg: 200 }])];
    expect(
      indicadoresDelMes(servicios, "2026-03", "2026-03-20").variacion,
    ).toBeUndefined();
  });

  it("la variación es una fracción", () => {
    const servicios = [
      recolectado("a", "2026-03-05", [{ tipo: "carton", kg: 103 }]),
      recolectado("b", "2026-02-05", [{ tipo: "carton", kg: 100 }]),
    ];
    expect(indicadoresDelMes(servicios, "2026-03", "2026-03-20").variacion).toBeCloseTo(
      0.03,
    );
    const baja = [
      recolectado("a", "2026-03-05", [{ tipo: "carton", kg: 50 }]),
      recolectado("b", "2026-02-05", [{ tipo: "carton", kg: 100 }]),
    ];
    expect(indicadoresDelMes(baja, "2026-03", "2026-03-20").variacion).toBe(-0.5);
  });

  it("un mes sin recolecciones da ceros", () => {
    expect(indicadoresDelMes([], "2026-03", "2026-03-20")).toEqual({
      kg: 0,
      toneladas: 0,
      co2eKg: 0,
      variacion: undefined,
    });
  });
});

describe("series del mes", () => {
  const servicios = [
    recolectado("a", "2026-03-02", [
      { tipo: "carton", kg: 100 },
      { tipo: "solventes", kg: 20 },
    ]),
    recolectado("b", "2026-03-02", [{ tipo: "plastico", kg: 30 }]),
    recolectado("c", "2026-03-09", [{ tipo: "aceite-usado", kg: 50 }]),
    recolectado("d", "2026-03-15", [{ tipo: "carton", kg: 60 }]),
    crearServicio({
      id: "e",
      estado: "EN_CAMINO",
      fecha: "2026-03-16",
      hitos: [hito("EN_CAMINO", "2026-03-16")],
    }),
  ];

  it("el acumulado tiene un punto por día, es creciente y su último punto es el total", () => {
    const acumulado = acumuladoPorDia(servicios, "2026-03");
    expect(acumulado.map((p) => p.fecha)).toEqual([
      "2026-03-02",
      "2026-03-09",
      "2026-03-15",
    ]);
    for (let i = 1; i < acumulado.length; i++) {
      expect(acumulado[i].kg).toBeGreaterThan(acumulado[i - 1].kg);
    }
    expect(acumulado.at(-1)?.kg).toBe(
      indicadoresDelMes(servicios, "2026-03", "2026-03-20").kg,
    );
  });

  it("manejo especial y peligrosos se separan por clasificación", () => {
    expect(barrasPorDia(servicios, "2026-03")).toEqual([
      { fecha: "2026-03-02", manejoEspecial: 130, peligrosos: 20 },
      { fecha: "2026-03-09", manejoEspecial: 0, peligrosos: 50 },
      { fecha: "2026-03-15", manejoEspecial: 60, peligrosos: 0 },
    ]);
  });

  it("la distribución por tipo va de más a menos y solo con kilos", () => {
    expect(distribucionPorTipo(servicios, "2026-03", "MANEJO_ESPECIAL")).toEqual([
      { tipo: "carton", kg: 160, co2eKg: 36.8 },
      { tipo: "plastico", kg: 30, co2eKg: 8.4 },
    ]);
    expect(
      distribucionPorTipo(servicios, "2026-03", "PELIGROSO").map((d) => d.tipo),
    ).toEqual(["aceite-usado", "solventes"]);
    expect(distribucionPorTipo(servicios, "2026-04", "PELIGROSO")).toEqual([]);
  });
});

describe("mesesDisponibles", () => {
  it("van del primer mes con recolecciones al mes de hoy", () => {
    const servicios = [
      recolectado("a", "2026-03-02", [{ tipo: "carton", kg: 1 }]),
      recolectado("b", "2025-11-20", [{ tipo: "carton", kg: 1 }]),
    ];
    expect(mesesDisponibles(servicios, "2026-01-10")).toEqual([
      "2025-11",
      "2025-12",
      "2026-01",
    ]);
  });

  it("un cliente sin recolecciones solo trae el mes de hoy", () => {
    expect(mesesDisponibles([crearServicio()], "2026-01-10")).toEqual(["2026-01"]);
    expect(mesesDisponibles([], "2026-01-10")).toEqual(["2026-01"]);
  });
});
