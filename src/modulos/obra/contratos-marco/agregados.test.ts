import { describe, expect, it } from "vitest";

import {
  conteoPorFiltro,
  resumenDeContratos,
  textoDeVigencia,
  tonoDeBarra,
} from "./agregados";

const HOY = "2026-12-07";

describe("agregados de contratos marco", () => {
  it("la barra es verde con 25% de saldo, ámbar con 20% y roja con 4%", () => {
    expect(tonoDeBarra(0.25)).toBe("verde");
    expect(tonoDeBarra(0.2)).toBe("ambar");
    expect(tonoDeBarra(0.06)).toBe("ambar");
    expect(tonoDeBarra(0.05)).toBe("rojo");
    expect(tonoDeBarra(0.04)).toBe("rojo");
  });

  it("el texto de vigencia dice cuánto falta o cuánto pasó", () => {
    expect(textoDeVigencia({ vigenciaFin: "2026-12-19" }, HOY)).toBe("vence en 12 días");
    expect(textoDeVigencia({ vigenciaFin: "2026-12-08" }, HOY)).toBe("vence en 1 día");
    expect(textoDeVigencia({ vigenciaFin: HOY }, HOY)).toBe("vence hoy");
    expect(textoDeVigencia({ vigenciaFin: "2026-11-17" }, HOY)).toBe(
      "venció hace 20 días",
    );
  });

  it("cuenta por estado y resume las tarjetas solo con los vigentes", () => {
    const consumo = (saldo: number) => ({
      consumido: 0,
      saldo,
      fraccionConsumida: 0,
      porPartida: [],
    });
    const filas = [
      { estado: "VIGENTE" as const, avisos: [], consumo: consumo(1_000) },
      {
        estado: "VIGENTE" as const,
        avisos: ["POR_VENCER" as const],
        consumo: consumo(500.5),
      },
      {
        estado: "VIGENTE" as const,
        avisos: ["POR_AGOTARSE" as const],
        consumo: consumo(100),
      },
      { estado: "VENCIDO" as const, avisos: [], consumo: consumo(9_000) },
    ];
    expect(conteoPorFiltro(filas)).toEqual({
      TODOS: 4,
      VIGENTE: 3,
      POR_INICIAR: 0,
      AGOTADO: 0,
      VENCIDO: 1,
    });
    expect(resumenDeContratos(filas)).toEqual({
      vigentes: 3,
      porVencer: 1,
      porAgotarse: 1,
      saldoVigente: 1_600.5,
    });
  });
});
