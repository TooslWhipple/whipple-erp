import { describe, expect, it } from "vitest";

import { sumar } from "@/nucleo/dinero";

import {
  CRITERIOS_DE_ENCAJE,
  ETIQUETA_ESTADO_LICITACION,
  criteriosCumplidos,
  decisionesDelMes,
  diasParaCerrar,
  errorDeDecision,
  estadoVisible,
  nivelDeEncaje,
  prePropuestaAjustada,
  puntosAResolver,
  puntuacionDeEncaje,
  recomendacionDe,
  textoDeCierre,
  totalDePrePropuesta,
  type EstadoVisibleDeLicitacion,
  type LicitacionDeVenta,
  type ValoracionDeCriterio,
} from "./licitaciones-de-venta";

const HOY = "2026-12-07";

function valoraciones(
  servicios: number,
  requisitos: number,
  fechas: number,
  documentos: number,
): ValoracionDeCriterio[] {
  return [
    { criterio: "SERVICIOS", puntos: servicios },
    { criterio: "REQUISITOS", puntos: requisitos },
    { criterio: "FECHAS", puntos: fechas },
    {
      criterio: "DOCUMENTOS",
      puntos: documentos,
      nota: "Falta la constancia de registro.",
    },
  ];
}

function unaLicitacion(parcial: Partial<LicitacionDeVenta> = {}): LicitacionDeVenta {
  return {
    id: "lv-0001",
    creadoEn: "2026-12-01T09:00:00-06:00",
    actualizadoEn: "2026-12-01T09:00:00-06:00",
    folio: "LV-2026-0001",
    portalId: "portal-energia",
    convocante: "Operadora costa afuera",
    titulo: "Suministro de tubería",
    origenId: "opo-01",
    detectadaEn: "2026-12-01",
    cierre: HOY,
    valoraciones: valoraciones(90, 90, 90, 90),
    estado: "POR_VALIDAR",
    prePropuesta: {
      alcance: "Suministro de tubería y conexiones",
      partidas: [
        { productoId: "prod-0001", cantidad: 10 },
        { productoId: "prod-0002", cantidad: 3 },
      ],
    },
    ...parcial,
  };
}

describe("encaje", () => {
  it("los pesos de los cuatro criterios suman 1 y llevan las etiquetas de la captura", () => {
    expect(sumar(CRITERIOS_DE_ENCAJE.map((c) => c.peso))).toBe(1);
    expect(CRITERIOS_DE_ENCAJE.map((c) => c.etiqueta)).toEqual([
      "Encaje con servicios",
      "Requisitos técnicos",
      "Fechas y capacidad",
      "Documentos",
    ]);
  });

  it("todo en 100 da 100, todo en 0 da 0 y un criterio que falta vale 0", () => {
    expect(puntuacionDeEncaje(valoraciones(100, 100, 100, 100))).toBe(100);
    expect(puntuacionDeEncaje(valoraciones(0, 0, 0, 0))).toBe(0);
    expect(puntuacionDeEncaje([{ criterio: "SERVICIOS", puntos: 100 }])).toBe(40);
  });

  it("pondera 40, 25, 20 y 15 y redondea", () => {
    expect(puntuacionDeEncaje(valoraciones(95, 90, 90, 90))).toBe(92);
    expect(puntuacionDeEncaje(valoraciones(70, 60, 65, 55))).toBe(64);
  });

  it("92 y 80 son altos, 79, 78, 64 y 50 medios, 49 y 41 bajos", () => {
    expect(nivelDeEncaje(92)).toBe("ALTO");
    expect(nivelDeEncaje(80)).toBe("ALTO");
    expect(nivelDeEncaje(79)).toBe("MEDIO");
    expect(nivelDeEncaje(78)).toBe("MEDIO");
    expect(nivelDeEncaje(64)).toBe("MEDIO");
    expect(nivelDeEncaje(50)).toBe("MEDIO");
    expect(nivelDeEncaje(49)).toBe("BAJO");
    expect(nivelDeEncaje(41)).toBe("BAJO");
  });

  it("un criterio con 70 cumple y con 69 no", () => {
    expect(criteriosCumplidos(valoraciones(70, 69, 100, 0))).toEqual([
      { criterio: "SERVICIOS", cumple: true },
      { criterio: "REQUISITOS", cumple: false },
      { criterio: "FECHAS", cumple: true },
      { criterio: "DOCUMENTOS", cumple: false },
    ]);
  });

  it("los puntos a resolver son las notas de los criterios que no cumplen", () => {
    expect(puntosAResolver(valoraciones(90, 90, 90, 60))).toEqual([
      "Falta la constancia de registro.",
    ]);
    expect(puntosAResolver(valoraciones(90, 90, 90, 90))).toEqual([]);
  });

  it("la recomendación sale del encaje en 80, 79, 50 y 49", () => {
    expect(recomendacionDe(80)).toBe("Participar (encaje 80 de 100)");
    expect(recomendacionDe(79)).toBe("Participar con reservas (encaje 79 de 100)");
    expect(recomendacionDe(50)).toBe("Participar con reservas (encaje 50 de 100)");
    expect(recomendacionDe(49)).toBe("No participar (encaje 49 de 100)");
  });
});

describe("cierre y estado visible", () => {
  it("días para cerrar: 0 el día del cierre, 1 mañana, −1 ayer y −8 hace ocho días", () => {
    expect(diasParaCerrar({ cierre: HOY }, HOY)).toBe(0);
    expect(diasParaCerrar({ cierre: "2026-12-08" }, HOY)).toBe(1);
    expect(diasParaCerrar({ cierre: "2026-12-06" }, HOY)).toBe(-1);
    expect(diasParaCerrar({ cierre: "2026-11-29" }, HOY)).toBe(-8);
  });

  it("el texto del cierre concuerda con los días", () => {
    expect(textoDeCierre(3)).toBe("cierra en 3 días");
    expect(textoDeCierre(1)).toBe("cierra en 1 día");
    expect(textoDeCierre(0)).toBe("cierra hoy");
    expect(textoDeCierre(-1)).toBe("cerró hace 1 día");
    expect(textoDeCierre(-8)).toBe("cerró hace 8 días");
  });

  it("por validar con cierre hoy sigue por validar; con cierre ayer cerró sin decidir", () => {
    expect(estadoVisible(unaLicitacion({ cierre: HOY }), HOY)).toBe("POR_VALIDAR");
    expect(estadoVisible(unaLicitacion({ cierre: "2026-12-06" }), HOY)).toBe(
      "CERRO_SIN_DECIDIR",
    );
    expect(
      estadoVisible(unaLicitacion({ cierre: "2026-12-06", estado: "VALIDADA" }), HOY),
    ).toBe("VALIDADA");
  });

  it("cada estado visible tiene etiqueta y tono", () => {
    const estados: EstadoVisibleDeLicitacion[] = [
      "POR_VALIDAR",
      "VALIDADA",
      "DESCARTADA",
      "CERRO_SIN_DECIDIR",
    ];
    for (const estado of estados) {
      expect(ETIQUETA_ESTADO_LICITACION[estado].etiqueta, estado).not.toBe("");
      expect(ETIQUETA_ESTADO_LICITACION[estado].tono, estado).toBeDefined();
    }
    expect(ETIQUETA_ESTADO_LICITACION.CERRO_SIN_DECIDIR.etiqueta).toBe(
      "Cerró sin decidir",
    );
  });
});

describe("decisiones", () => {
  it("validar una por validar que cierra hoy se puede", () => {
    expect(errorDeDecision(unaLicitacion(), "VALIDAR", undefined, HOY)).toBeNull();
  });

  it("descartar sin motivo falla y con motivo pasa", () => {
    expect(errorDeDecision(unaLicitacion(), "DESCARTAR", "  ", HOY)).toBe(
      "Escribe el motivo del descarte.",
    );
    expect(
      errorDeDecision(unaLicitacion(), "DESCARTAR", "Fuera de zona", HOY),
    ).toBeNull();
  });

  it("decidir una vencida o ya decidida falla", () => {
    expect(
      errorDeDecision(unaLicitacion({ cierre: "2026-12-06" }), "VALIDAR", undefined, HOY),
    ).toMatch(/cerró sin decidir/);
    expect(
      errorDeDecision(unaLicitacion({ estado: "VALIDADA" }), "AJUSTAR", undefined, HOY),
    ).toMatch(/ya está validada/);
    expect(
      errorDeDecision(unaLicitacion({ estado: "DESCARTADA" }), "VALIDAR", undefined, HOY),
    ).toMatch(/ya está descartada/);
  });

  it("el ajuste exige alcance y cantidades enteras positivas", () => {
    const { prePropuesta } = unaLicitacion();
    expect(
      prePropuestaAjustada(prePropuesta, { alcance: " ", cantidades: [1, 1] }),
    ).toMatchObject({ ok: false, campo: "alcance" });
    expect(
      prePropuestaAjustada(prePropuesta, { alcance: "Ok", cantidades: [1, 0] }),
    ).toMatchObject({ ok: false, campo: "cantidad", indice: 1 });
    expect(
      prePropuestaAjustada(prePropuesta, { alcance: "Ok", cantidades: [1.5, 2] }),
    ).toMatchObject({ ok: false, campo: "cantidad", indice: 0 });
    expect(
      prePropuestaAjustada(prePropuesta, {
        alcance: " Nuevo alcance ",
        cantidades: [12, 4],
        notaDeAjuste: " Se suma la instalación ",
      }),
    ).toEqual({
      ok: true,
      prePropuesta: {
        alcance: "Nuevo alcance",
        partidas: [
          { productoId: "prod-0001", cantidad: 12 },
          { productoId: "prod-0002", cantidad: 4 },
        ],
        notaDeAjuste: "Se suma la instalación",
      },
    });
  });

  it("cuenta las decisiones del mes de hoy", () => {
    expect(
      decisionesDelMes(
        [
          { fecha: "2026-12-01T09:00:00-06:00" },
          { fecha: "2026-12-07T18:00:00-06:00" },
          { fecha: "2026-11-30T23:00:00-06:00" },
        ],
        HOY,
      ),
    ).toBe(2);
  });
});

describe("total de la pre-propuesta", () => {
  it("suma precio por cantidad y una partida sin precio no suma", () => {
    const partidas = unaLicitacion().prePropuesta.partidas;
    expect(
      totalDePrePropuesta(
        partidas,
        new Map([
          ["prod-0001", 125.5],
          ["prod-0002", 1_000],
        ]),
      ),
    ).toBe(4_255);
    expect(totalDePrePropuesta(partidas, new Map([["prod-0002", 1_000]]))).toBe(3_000);
    expect(totalDePrePropuesta(partidas, new Map())).toBe(0);
  });
});
