import { describe, expect, it } from "vitest";

import { sumarDias } from "@/nucleo/fechas";

import type { LicitacionDeVenta } from "../dominio/licitaciones-de-venta";
import {
  conteoPorFiltro,
  decididasDelMes,
  fraseDelEscaneo,
  porCerrarEnLaSemana,
  textoDeDecisionesDelMes,
  tonoDeEncaje,
} from "./agregados";

const HOY = "2026-12-07";
const MOMENTO = "2026-12-01T09:00:00-06:00";

function unaLicitacion(
  id: string,
  diasAlCierre: number,
  estado: LicitacionDeVenta["estado"] = "POR_VALIDAR",
): LicitacionDeVenta {
  return {
    id,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    folio: `LV-2026-${id}`,
    portalId: "portal-energia",
    convocante: "Operadora",
    titulo: "Suministro",
    origenId: "opo-01",
    detectadaEn: "2026-12-01",
    cierre: sumarDias(HOY, diasAlCierre),
    valoraciones: [],
    estado,
    prePropuesta: { alcance: "Suministro", partidas: [] },
  };
}

describe("agregados de licitaciones de venta", () => {
  it("el texto de decisiones del mes concuerda en singular y plural", () => {
    expect(textoDeDecisionesDelMes(1)).toBe("1 decisión registrada este mes");
    expect(textoDeDecisionesDelMes(3)).toBe("3 decisiones registradas este mes");
    expect(textoDeDecisionesDelMes(0)).toBe("0 decisiones registradas este mes");
  });

  it("el tono del encaje sigue sus tres niveles", () => {
    expect(tonoDeEncaje(92)).toBe("verde");
    expect(tonoDeEncaje(80)).toBe("verde");
    expect(tonoDeEncaje(79)).toBe("ambar");
    expect(tonoDeEncaje(50)).toBe("ambar");
    expect(tonoDeEncaje(49)).toBe("rojo");
  });

  it("la frase del escaneo dice los ocho portales y las nuevas, o que aún no se escanea", () => {
    expect(fraseDelEscaneo(undefined)).toBe("Aún no se escanea hoy.");
    expect(
      fraseDelEscaneo({
        id: "esl-0001",
        creadoEn: MOMENTO,
        actualizadoEn: MOMENTO,
        fecha: HOY,
        porPortal: [],
        nuevas: 2,
      }),
    ).toBe("Hoy 6:00 se revisaron 8 portales · 2 licitaciones nuevas con posible encaje");
  });

  it("cuenta por filtro con el estado visible y las que cierran en la semana", () => {
    const licitaciones = [
      unaLicitacion("1", 3),
      unaLicitacion("2", 12),
      unaLicitacion("3", -1),
      unaLicitacion("4", 2, "VALIDADA"),
      unaLicitacion("5", 5, "DESCARTADA"),
    ];
    expect(conteoPorFiltro(licitaciones, HOY)).toEqual({
      TODAS: 5,
      POR_VALIDAR: 2,
      VALIDADA: 1,
      DESCARTADA: 1,
    });
    expect(porCerrarEnLaSemana(licitaciones, HOY)).toBe(1);
  });

  it("las decididas del mes no cuentan los ajustes ni otros meses", () => {
    const decision = (accion: "VALIDAR" | "AJUSTAR" | "DESCARTAR", fecha: string) => ({
      id: `dlv-${accion}-${fecha}`,
      creadoEn: fecha,
      actualizadoEn: fecha,
      licitacionId: "lv-0001",
      accion,
      usuarioId: "usr-009",
      fecha,
    });
    expect(
      decididasDelMes(
        [
          decision("VALIDAR", "2026-12-02T10:00:00-06:00"),
          decision("DESCARTAR", "2026-12-03T10:00:00-06:00"),
          decision("AJUSTAR", "2026-12-04T10:00:00-06:00"),
          decision("VALIDAR", "2026-11-30T10:00:00-06:00"),
        ],
        HOY,
      ),
    ).toBe(2);
  });
});
