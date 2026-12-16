import { describe, expect, it } from "vitest";

import {
  TOLERANCIA_DE_MERMA,
  nivelDeScore,
  ordenarScorecards,
  type ScorecardDeProveedor,
} from "../dominio/scorecard";
import {
  barraDeMerma,
  conteoPorNivel,
  filtrarPorNivel,
  indicadoresDeScorecard,
} from "./agregados";

function scorecard(
  proveedorId: string,
  score: number,
  merma: number,
): ScorecardDeProveedor {
  return {
    proveedorId,
    clase: "A",
    ordenes: 2,
    piezasPedidas: 100,
    piezasRecibidas: 100,
    puntualidad: 1,
    cumplimiento: 1,
    tasaDeDanos: 0,
    merma,
    tolerancia: TOLERANCIA_DE_MERMA,
    precioVsLista: 0,
    score,
    nivel: nivelDeScore(score),
    alertas: merma > TOLERANCIA_DE_MERMA ? ["Merma"] : [],
  };
}

const scorecards = ordenarScorecards([
  scorecard("a", 60, 0.1),
  scorecard("b", 95, 0),
  scorecard("c", 70, TOLERANCIA_DE_MERMA),
]);

describe("scorecard de proveedores", () => {
  it("las tarjetas cuentan evaluados, promedio y rojos", () => {
    expect(indicadoresDeScorecard(scorecards)).toEqual({
      evaluados: 3,
      promedio: 75,
      rojos: 1,
      alertas: 1,
    });
  });

  it("las pastillas por nivel suman el total", () => {
    const conteo = conteoPorNivel(scorecards);
    expect(conteo.VERDE + conteo.AMARILLO + conteo.ROJO).toBe(conteo.TODOS);
    expect(filtrarPorNivel(scorecards, "AMARILLO").map((s) => s.proveedorId)).toEqual([
      "c",
    ]);
  });

  it("la barra de merma es roja exactamente cuando la merma supera la tolerancia", () => {
    expect(barraDeMerma(scorecard("x", 80, 0.1)).tono).toBe("rojo");
    expect(barraDeMerma(scorecard("x", 80, TOLERANCIA_DE_MERMA)).tono).toBe("verde");
    expect(barraDeMerma(scorecard("x", 80, 0)).tono).toBe("verde");
  });

  it("la tabla sale de mayor a menor puntaje", () => {
    expect(scorecards.map((s) => s.score)).toEqual([95, 70, 60]);
  });
});
