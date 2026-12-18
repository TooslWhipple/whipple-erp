import { describe, expect, it } from "vitest";

import {
  formatCantidad,
  formatFecha,
  formatFechaLarga,
  formatImporte,
  formatKilos,
  formatMesAnio,
  formatMomento,
  formatMoneda,
  formatMonedaCompacta,
  formatNumero,
  formatPorcentaje,
  haceCuanto,
  normalizarBusqueda,
} from "./formato";

describe("formato", () => {
  it("moneda con dos decimales", () => {
    expect(formatMoneda(1234.5)).toBe("$1,234.50");
    expect(formatMoneda(0)).toBe("$0.00");
    expect(formatMoneda(1234.5, "USD")).toBe("USD 1,234.50");
  });

  it("importe sin símbolo", () => {
    expect(formatImporte(1234.5)).toBe("1,234.50");
  });

  it("moneda compacta", () => {
    expect(formatMonedaCompacta(1_234_567)).toBe("$1.2 M");
    expect(formatMonedaCompacta(350_000)).toBe("$350.0 mil");
    expect(formatMonedaCompacta(-2_500_000)).toBe("-$2.5 M");
    expect(formatMonedaCompacta(980)).toBe("$980");
  });

  it("número y porcentaje", () => {
    expect(formatNumero(1234.567)).toBe("1,234.57");
    expect(formatPorcentaje(0.125)).toBe("12.5%");
    expect(formatPorcentaje(0.1234, 2)).toBe("12.34%");
    expect(formatPorcentaje(0.5, 0)).toBe("50%");
  });

  it("kilos con separador de miles, hasta dos decimales y su unidad", () => {
    expect(formatKilos(1250)).toBe("1,250 kg");
    expect(formatKilos(593.5)).toBe("593.5 kg");
    expect(formatKilos(12.345)).toBe("12.35 kg");
  });

  it("cantidad con su sustantivo", () => {
    expect(formatCantidad(0, "día", "días")).toBe("0 días");
    expect(formatCantidad(1, "día", "días")).toBe("1 día");
    expect(formatCantidad(2, "día", "días")).toBe("2 días");
    expect(formatCantidad(1250, "pieza", "piezas")).toBe("1,250 piezas");
  });

  it("fechas", () => {
    expect(formatFecha("2026-12-06")).toBe("06 dic 2026");
    expect(formatFechaLarga("2026-12-06")).toBe("domingo, 6 de diciembre de 2026");
    expect(formatMesAnio("2026-12")).toBe("dic 2026");
    expect(formatMomento("2026-12-06T15:56:00-06:00")).toBe("06 dic 2026 · 15:56");
  });

  it("haceCuanto", () => {
    const ahora = "2026-12-06T15:56:00-06:00";
    expect(haceCuanto("2026-12-06T15:55:30-06:00", ahora)).toBe("hace un momento");
    expect(haceCuanto("2026-12-06T15:42:00-06:00", ahora)).toBe("hace 14 min");
    expect(haceCuanto("2026-12-06T13:56:00-06:00", ahora)).toBe("hace 2 h");
    expect(haceCuanto("2026-12-03T15:56:00-06:00", ahora)).toBe("hace 3 d");
    expect(haceCuanto("2026-10-01T10:00:00-06:00", ahora)).toBe("01 oct 2026");
  });

  it("normaliza texto de búsqueda sin acentos ni mayúsculas", () => {
    expect(normalizarBusqueda("  Alejandro Garza Treviño ")).toBe(
      "alejandro garza trevino",
    );
    expect(normalizarBusqueda("ÁRBOL Ñandú Pingüino")).toBe("arbol nandu pinguino");
    expect(normalizarBusqueda("")).toBe("");
  });
});
