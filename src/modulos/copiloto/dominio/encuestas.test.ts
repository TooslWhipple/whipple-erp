import { describe, expect, it } from "vitest";

import { sumarDias } from "@/nucleo/fechas";

import {
  DIAS_SIN_SEGUIMIENTO,
  MESES_DE_ENCUESTA,
  admiteSeguimiento,
  detractoresSinSeguimiento,
  encuestasDelPeriodo,
  fraccionDeTipo,
  insights,
  nps,
  npsPorMes,
  npsPorSucursal,
  npsPorTema,
  temaQueMasCae,
  tipoDeRespuesta,
} from "./encuestas";
import { HOY, encuestasCon, unaEncuesta } from "./fixtures";

const OCTUBRE = "2026-10-15";
const NOVIEMBRE = "2026-11-10";
const SEGUIMIENTO = {
  nota: "Se habló con el cliente",
  usuarioId: "usr-009",
  momento: "2026-12-01T10:00:00-06:00",
};

/** Diez respuestas con NPS 50 y diez con NPS 20. */
const NPS_50 = [9, 9, 9, 9, 9, 9, 7, 7, 7, 3];
const NPS_20 = [9, 9, 9, 9, 7, 7, 7, 7, 3, 3];

const nombre = (id: string) => (id === "suc-001" ? "Matriz" : "Guadalajara");

describe("NPS", () => {
  it("clasifica de 9 a 10, de 7 a 8 y de 0 a 6", () => {
    expect([10, 9, 8, 7, 6, 0].map(tipoDeRespuesta)).toEqual([
      "PROMOTOR",
      "PROMOTOR",
      "PASIVO",
      "PASIVO",
      "DETRACTOR",
      "DETRACTOR",
    ]);
  });

  it("6 promotores, 2 pasivos y 2 detractores dan 40; sin respuestas es null", () => {
    expect(nps(encuestasCon([9, 9, 10, 10, 9, 9, 7, 8, 6, 0]))).toBe(40);
    expect(nps([])).toBeNull();
  });

  it("una diferencia negativa mínima redondea a cero, no a menos cero", () => {
    expect(nps(encuestasCon([...Array.from({ length: 300 }, () => 7), 2]))).toBe(0);
  });

  it("fraccionDeTipo es la parte de las respuestas de un tipo; sin respuestas es 0", () => {
    const encuestas = encuestasCon([9, 9, 10, 10, 9, 9, 7, 8, 6, 0]);
    expect(fraccionDeTipo(encuestas, "PROMOTOR")).toBe(0.6);
    expect(fraccionDeTipo(encuestas, "DETRACTOR")).toBe(0.2);
    expect(fraccionDeTipo([], "PROMOTOR")).toBe(0);
  });
});

describe("periodo", () => {
  it("va del inicio del quinto mes anterior a hoy", () => {
    const dentro = ["2026-07-01", HOY];
    const fechas = ["2026-06-30", ...dentro, sumarDias(HOY, 1)];
    expect(
      encuestasDelPeriodo(
        fechas.map((fecha) => unaEncuesta({ fecha })),
        HOY,
      ).map((e) => e.fecha),
    ).toEqual(dentro);
  });

  it("trae los seis meses, con null en el que no tiene respuestas", () => {
    const meses = npsPorMes(encuestasCon([9], { fecha: NOVIEMBRE }), HOY);
    expect(meses).toHaveLength(MESES_DE_ENCUESTA);
    expect(meses[0]).toEqual({ mes: "2026-07", nps: null, respuestas: 0 });
    expect(meses[4]).toEqual({ mes: "2026-11", nps: 100, respuestas: 1 });
  });
});

describe("por tema y por sucursal", () => {
  it("los temas salen solo con respuestas, en el orden del catálogo", () => {
    expect(
      npsPorTema([
        ...encuestasCon([3], { tema: "PRECIO" }),
        ...encuestasCon([9, 7], { tema: "ATENCION" }),
      ]),
    ).toEqual([
      { tema: "ATENCION", nps: 50, respuestas: 2 },
      { tema: "PRECIO", nps: -100, respuestas: 1 },
    ]);
  });

  it("las sucursales salen de la peor a la mejor", () => {
    expect(
      npsPorSucursal([
        ...encuestasCon([9]),
        ...encuestasCon([7], { sucursalId: "suc-002" }),
      ]).map((s) => [s.sucursalId, s.nps]),
    ).toEqual([
      ["suc-002", 0],
      ["suc-001", 100],
    ]);
  });
});

describe("temaQueMasCae", () => {
  const entrega = (calificaciones: readonly number[], fecha: string) =>
    encuestasCon(calificaciones, { tema: "ENTREGA", fecha });

  it("con cinco respuestas por mes cuenta la caída y con cuatro no", () => {
    const octubre = entrega([9, 9, 9, 7, 7], OCTUBRE);
    expect(
      temaQueMasCae([...octubre, ...entrega([9, 7, 7, 7, 7], NOVIEMBRE)], HOY),
    ).toMatchObject({ tema: "ENTREGA", npsPrevio: 60, npsUltimo: 20, caida: 40 });
    expect(
      temaQueMasCae([...octubre, ...entrega([9, 7, 7, 7], NOVIEMBRE)], HOY),
    ).toBeUndefined();
  });

  it("entre varios gana el que más pierde, y el que sube no sale", () => {
    const encuestas = [
      ...entrega(NPS_50, OCTUBRE),
      ...entrega(NPS_20, NOVIEMBRE),
      ...encuestasCon([9, 9, 9, 9, 7], { tema: "CALIDAD", fecha: OCTUBRE }),
      ...encuestasCon([9, 9, 9, 7, 7], { tema: "CALIDAD", fecha: NOVIEMBRE }),
    ];
    expect(temaQueMasCae(encuestas, HOY)).toEqual({
      tema: "ENTREGA",
      mesPrevio: "2026-10",
      npsPrevio: 50,
      mesUltimo: "2026-11",
      npsUltimo: 20,
      caida: 30,
    });
    expect(
      temaQueMasCae([...entrega(NPS_20, OCTUBRE), ...entrega(NPS_50, NOVIEMBRE)], HOY),
    ).toBeUndefined();
  });
});

describe("detractoresSinSeguimiento", () => {
  it("cuenta los de más de siete días sin seguimiento, primero el más antiguo", () => {
    const detractor = (dias: number) =>
      unaEncuesta({ id: `d${dias}`, calificacion: 4, fecha: sumarDias(HOY, -dias) });
    expect(
      detractoresSinSeguimiento(
        [
          detractor(DIAS_SIN_SEGUIMIENTO),
          detractor(DIAS_SIN_SEGUIMIENTO + 1),
          detractor(30),
          { ...detractor(40), seguimiento: SEGUIMIENTO },
          unaEncuesta({ calificacion: 7, fecha: OCTUBRE }),
        ],
        HOY,
      ).map((e) => e.id),
    ).toEqual(["d30", "d8"]);
  });

  it("solo un detractor sin seguimiento lo admite", () => {
    expect(admiteSeguimiento(unaEncuesta({ calificacion: 6 }))).toBe(true);
    expect(admiteSeguimiento(unaEncuesta({ calificacion: 7 }))).toBe(false);
    expect(
      admiteSeguimiento(unaEncuesta({ calificacion: 6, seguimiento: SEGUIMIENTO })),
    ).toBe(false);
  });
});

describe("insights", () => {
  const completas = [
    ...encuestasCon(NPS_50, { tema: "ENTREGA", fecha: OCTUBRE }),
    ...encuestasCon(NPS_20, { tema: "ENTREGA", fecha: NOVIEMBRE }),
    ...encuestasCon([7, 7, 7, 7, 3], {
      tema: "PRECIO",
      fecha: NOVIEMBRE,
      sucursalId: "suc-002",
    }),
  ];

  it("salen los cuatro en su orden, cada uno con su severidad", () => {
    const lista = insights(completas, HOY, nombre);
    expect(lista.map((i) => [i.clave, i.severidad])).toEqual([
      ["TEMA_QUE_MAS_CAE", "ALTA"],
      ["SIN_SEGUIMIENTO", "ALTA"],
      ["SUCURSAL_CON_MENOR_NPS", "MEDIA"],
      ["MEJOR_TEMA", "BAJA"],
    ]);
    expect(lista.every((i) => i.accion !== "")).toBe(true);
    expect(lista[0].detalle).toContain("30 puntos menos");
    expect(lista[1].titulo).toBe("4 detractores sin seguimiento");
  });

  it("la peor sucursal sale por su nombre, no por su id", () => {
    const peor = insights(completas, HOY, nombre).find(
      (i) => i.clave === "SUCURSAL_CON_MENOR_NPS",
    );
    expect(peor?.titulo).toBe("Guadalajara tiene el NPS más bajo");
  });

  it("con una sola sucursal no hay insight de sucursal", () => {
    const unaSola = completas.filter((e) => e.sucursalId === "suc-001");
    expect(insights(unaSola, HOY, nombre).map((i) => i.clave)).not.toContain(
      "SUCURSAL_CON_MENOR_NPS",
    );
  });

  it("el mejor tema ignora uno con menos de cinco respuestas", () => {
    const lista = insights(
      [
        ...encuestasCon([9, 9, 9, 9], { tema: "CALIDAD" }),
        ...encuestasCon([9, 7, 7, 7, 7], { tema: "PRECIO" }),
      ],
      HOY,
      nombre,
    );
    expect(lista.map((i) => i.titulo)).toEqual(["Precio es lo mejor calificado"]);
  });

  it("sin encuestas no hay insights", () => {
    expect(insights([], HOY, nombre)).toEqual([]);
  });
});
