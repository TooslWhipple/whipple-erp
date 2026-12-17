import { describe, expect, it } from "vitest";

import {
  datosDeAcumulado,
  datosDeBarras,
  deltaDeVariacion,
  formatCo2e,
  formatKg,
  formatToneladas,
  sectoresDeDona,
  subtextoDelRecolectado,
} from "./agregados";
import { indicadoresDelMes } from "./dominio/indicadores";
import { recolectado } from "./dominio/fixtures";

describe("deltaDeVariacion", () => {
  it("una variación positiva sube en rojo y una negativa baja en verde", () => {
    expect(deltaDeVariacion(0.03)).toEqual({
      texto: "3% más que el mes anterior",
      direccion: "sube",
      tono: "peligro",
    });
    expect(deltaDeVariacion(-0.125)).toEqual({
      texto: "13% menos que el mes anterior",
      direccion: "baja",
      tono: "positivo",
    });
  });

  it("sin comparativo no hay delta, y el texto no lleva flecha", () => {
    expect(deltaDeVariacion(undefined)).toBeUndefined();
    for (const v of [0.5, -0.5]) {
      expect(deltaDeVariacion(v)?.texto).not.toMatch(/[↑↓▲▼]/);
    }
  });

  it("con variación 0 no hay delta (ni flecha) y el igual va en el subtexto junto a los kilos", () => {
    expect(deltaDeVariacion(0)).toBeUndefined();
    expect(subtextoDelRecolectado(1250, 0)).toBe("1,250 kg · Igual que el mes anterior");
    expect(subtextoDelRecolectado(1250, 0.1)).toBe("1,250 kg");
    expect(subtextoDelRecolectado(1250, undefined)).toBe("1,250 kg");
  });
});

describe("formatos", () => {
  it("1,800 kg se muestran como 1.8 toneladas", () => {
    const indicadores = indicadoresDelMes(
      [recolectado("a", "2026-03-02", [{ tipo: "carton", kg: 1800 }])],
      "2026-03",
      "2026-03-10",
    );
    expect(formatToneladas(indicadores.toneladas)).toBe("1.8 toneladas");
    expect(formatToneladas(1)).toBe("1 tonelada");
    expect(formatKg(1250)).toBe("1,250 kg");
    expect(formatCo2e(312.5)).toBe("312.5 kg CO2e");
  });

  it("las series usan el día del mes como eje", () => {
    expect(datosDeAcumulado([{ fecha: "2026-03-02", kg: 10 }])).toEqual([
      { dia: "2", kg: 10 },
    ]);
    expect(
      datosDeBarras([{ fecha: "2026-03-15", manejoEspecial: 5, peligrosos: 1 }]),
    ).toEqual([{ dia: "15", manejoEspecial: 5, peligrosos: 1 }]);
  });
});

describe("sectoresDeDona", () => {
  it("van de más a menos kilos y con tonos distintos", () => {
    const sectores = sectoresDeDona([
      { tipo: "plastico", kg: 30, co2eKg: 8.4 },
      { tipo: "carton", kg: 160, co2eKg: 36.8 },
      { tipo: "basura", kg: 90, co2eKg: 22.5 },
    ]);
    expect(sectores.map((s) => s.etiqueta)).toEqual(["Cartón", "Basura", "Plástico"]);
    expect(sectores.map((s) => s.valor)).toEqual([160, 90, 30]);
    expect(new Set(sectores.map((s) => s.tono)).size).toBe(3);
  });
});
