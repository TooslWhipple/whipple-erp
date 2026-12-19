import { describe, expect, it } from "vitest";

import {
  TEXTO_SIN_DATO,
  contenidoDelDiario,
  reporteDiarioDeDireccion,
  type ClaveDelDiario,
  type EntradaDelDiario,
} from "./diario";

const BASE: EntradaDelDiario = {
  ventas: { ultimaSemana: 120, semanaAnterior: 100 },
  semanas: [
    { semana: "2026-11-30", total: 80 },
    { semana: "2026-12-07", total: 120 },
  ],
  entregas: { entregas: 10, aTiempo: 9 },
  cotizacionesAbiertas: 4,
  cartera: { saldo: 100, vencido: 10 },
};

function valorDe(entrada: EntradaDelDiario, clave: ClaveDelDiario) {
  return reporteDiarioDeDireccion(entrada).indicadores.find((i) => i.clave === clave);
}

describe("reporte diario de dirección", () => {
  it("120 de venta contra 100 la semana anterior da +20 %", () => {
    const ventas = valorDe(BASE, "ventas");
    expect(ventas?.valor).toBeCloseTo(0.2);
    expect(ventas?.texto).toBe("+20.0%");
    expect(ventas?.tono).toBe("positivo");
  });

  it("sin venta anterior da null y no infinito", () => {
    const ventas = valorDe(
      { ...BASE, ventas: { ultimaSemana: 120, semanaAnterior: 0 } },
      "ventas",
    );
    expect(ventas?.valor).toBeNull();
    expect(ventas?.texto).toBe(TEXTO_SIN_DATO);
  });

  it("cartera con 10 de vencido sobre 100 de saldo da 90 % al corriente; saldo cero da null", () => {
    expect(valorDe(BASE, "cartera")?.valor).toBeCloseTo(0.9);
    expect(valorDe(BASE, "cartera")?.texto).toBe("90.0%");
    expect(
      valorDe({ ...BASE, cartera: { saldo: 0, vencido: 0 } }, "cartera")?.valor,
    ).toBeNull();
  });

  it("sin entregas el indicador queda sin dato y se rotula de la empresa", () => {
    const sinEntregas = valorDe(
      { ...BASE, entregas: { entregas: 0, aTiempo: 0 } },
      "entregas",
    );
    expect(sinEntregas?.valor).toBeNull();
    expect(sinEntregas?.etiqueta).toBe("Entregas a tiempo (empresa)");
    expect(valorDe({ ...BASE, entregas: null }, "entregas")?.texto).toBe(TEXTO_SIN_DATO);
    expect(valorDe(BASE, "entregas")?.valor).toBeCloseTo(0.9);
  });

  it("con ventas apagadas, ventas y cotizaciones quedan sin dato y la serie vacía", () => {
    const resultado = reporteDiarioDeDireccion({
      ...BASE,
      ventas: null,
      semanas: null,
      cotizacionesAbiertas: null,
    });
    expect(resultado.semanas).toEqual([]);
    expect(
      resultado.indicadores.filter((i) => i.valor === null).map((i) => i.clave),
    ).toEqual(["ventas", "cotizaciones"]);
  });

  it("el contenido de correo trae los cuatro indicadores y la semana más reciente primero", () => {
    const contenido = contenidoDelDiario(reporteDiarioDeDireccion(BASE));
    expect(contenido.indicadores).toHaveLength(4);
    expect(contenido.filas[0]).toBe("Semana del 07 dic 2026: $120.00");
  });
});
