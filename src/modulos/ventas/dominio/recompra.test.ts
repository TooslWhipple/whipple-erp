import { describe, expect, it } from "vitest";

import { sumarDias } from "@/nucleo/fechas";

import { cicloDeRecompra } from "./recompra";

const HOY = "2026-12-07";

/** Tres compras con 70 y 80 días entre ellas; la última, `hace` días antes de hoy. */
function comprasCon(hace: number): string[] {
  const ultima = sumarDias(HOY, -hace);
  const segunda = sumarDias(ultima, -80);
  const primera = sumarDias(segunda, -70);
  return [segunda, ultima, primera];
}

describe("cicloDeRecompra", () => {
  it("promedia los días entre compras y está en ventana a 12 días de la próxima", () => {
    const ciclo = cicloDeRecompra(comprasCon(63), HOY);
    expect(ciclo).toEqual({
      compras: 3,
      cicloDias: 75,
      ultimaCompra: sumarDias(HOY, -63),
      proximaCompra: sumarDias(HOY, 12),
      diasRestantes: 12,
      avance: 0.84,
      estado: "EN_VENTANA",
    });
  });

  it("queda atrasada cuando pasaron más de 15 días de la próxima compra", () => {
    const ciclo = cicloDeRecompra(comprasCon(100), HOY);
    expect(ciclo?.diasRestantes).toBe(-25);
    expect(ciclo?.avance).toBe(1);
    expect(ciclo?.estado).toBe("ATRASADA");
  });

  it("está en ciclo lejos de la próxima compra", () => {
    expect(cicloDeRecompra(comprasCon(10), HOY)?.estado).toBe("EN_CICLO");
  });

  it("devuelve nulo con una sola compra o con dos el mismo día", () => {
    expect(cicloDeRecompra(["2026-11-01"], HOY)).toBeNull();
    expect(cicloDeRecompra(["2026-11-01", "2026-11-01"], HOY)).toBeNull();
    expect(cicloDeRecompra([], HOY)).toBeNull();
  });

  it("el ciclo mínimo es de un día", () => {
    expect(cicloDeRecompra(["2026-12-06", "2026-12-07"], HOY)?.cicloDias).toBe(1);
  });
});
