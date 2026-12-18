import { describe, expect, it } from "vitest";

import type { ResultadoReporte } from "../reportes/tipos";
import {
  TIPOS_DE_REPORTE_PROGRAMABLE,
  TIPO_DIARIO_DE_DIRECCION,
  asuntoDeReporte,
  contenidoDeResultado,
  cuerpoDeReporte,
  diaDeLaSemana,
  errorDeReporte,
  erroresDeReporte,
  etiquetaDeFrecuencia,
  periodoDeReporte,
  tocaHoy,
  type EntradaDeReporte,
} from "./dominio";

const LUNES = "2026-12-07";
const MARTES = "2026-12-08";

const VALIDA: EntradaDeReporte = {
  nombre: "Ventas del equipo",
  tipo: "ventas-por-vendedor",
  frecuencia: "DIARIA",
  hora: "08:00",
  destinatarioIds: ["usr-001"],
};

describe("cuándo toca un reporte", () => {
  it("el diario siempre toca", () => {
    expect(tocaHoy({ frecuencia: "DIARIA" }, LUNES)).toBe(true);
    expect(tocaHoy({ frecuencia: "DIARIA" }, MARTES)).toBe(true);
  });

  it("un semanal del lunes solo toca en lunes", () => {
    expect(diaDeLaSemana(LUNES)).toBe(1);
    expect(diaDeLaSemana("2026-12-13")).toBe(7);
    expect(tocaHoy({ frecuencia: "SEMANAL", diaDeSemana: 1 }, LUNES)).toBe(true);
    expect(tocaHoy({ frecuencia: "SEMANAL", diaDeSemana: 1 }, MARTES)).toBe(false);
  });

  it("un mensual del día 31 toca el 28 de febrero y no el 27", () => {
    expect(tocaHoy({ frecuencia: "MENSUAL", diaDelMes: 31 }, "2027-02-28")).toBe(true);
    expect(tocaHoy({ frecuencia: "MENSUAL", diaDelMes: 31 }, "2027-02-27")).toBe(false);
    expect(tocaHoy({ frecuencia: "MENSUAL", diaDelMes: 1 }, "2026-12-01")).toBe(true);
    expect(tocaHoy({ frecuencia: "MENSUAL", diaDelMes: 1 }, "2026-12-02")).toBe(false);
  });
});

describe("validación de una definición", () => {
  it("una definición completa no tiene errores", () => {
    expect(errorDeReporte(VALIDA)).toBeNull();
  });

  it("la hora «25:00» y «8:5» son inválidas", () => {
    for (const hora of ["25:00", "8:5"]) {
      expect(errorDeReporte({ ...VALIDA, hora })?.campo, hora).toBe("hora");
    }
  });

  it("exige nombre, día de su frecuencia y al menos un destinatario", () => {
    const campos = erroresDeReporte({
      ...VALIDA,
      nombre: "  ",
      frecuencia: "MENSUAL",
      diaDelMes: 32,
      destinatarioIds: [],
    }).map((e) => e.campo);
    expect(campos).toEqual(["nombre", "diaDelMes", "destinatarioIds"]);
    expect(errorDeReporte({ ...VALIDA, frecuencia: "SEMANAL" })?.campo).toBe(
      "diaDeSemana",
    );
  });
});

describe("textos del reporte", () => {
  it("la etiqueta de frecuencia sale legible", () => {
    expect(etiquetaDeFrecuencia({ frecuencia: "DIARIA", hora: "08:00" })).toBe(
      "Diario 8:00",
    );
    expect(
      etiquetaDeFrecuencia({ frecuencia: "SEMANAL", diaDeSemana: 1, hora: "09:00" }),
    ).toBe("Lunes 9:00");
    expect(
      etiquetaDeFrecuencia({ frecuencia: "MENSUAL", diaDelMes: 1, hora: "08:00" }),
    ).toBe("Mensual, día 1 8:00");
  });

  it("los tipos programables son el diario y los once reportes", () => {
    expect(TIPOS_DE_REPORTE_PROGRAMABLE).toHaveLength(12);
    expect(TIPOS_DE_REPORTE_PROGRAMABLE[0].tipo).toBe(TIPO_DIARIO_DE_DIRECCION);
  });

  it("el cuerpo no contiene «{{» aunque un nombre de cliente lo traiga", () => {
    const resultado: ResultadoReporte = {
      indicadores: [{ etiqueta: "Venta", valor: 1500, tipo: "moneda" }],
      grafica: { datos: [], claveX: "x", series: [], formato: "moneda" },
      tabla: {
        columnas: [
          { clave: "cliente", etiqueta: "Cliente", tipo: "texto" },
          { clave: "venta", etiqueta: "Venta", tipo: "moneda" },
        ],
        filas: [
          { cliente: "Aceros {{nombre}} {{{x}}}", venta: 1000 },
          ...Array.from({ length: 6 }, (_, i) => ({ cliente: `C${i}`, venta: i })),
        ],
      },
    };
    const contenido = contenidoDeResultado(resultado);
    expect(contenido.indicadores).toEqual([{ etiqueta: "Venta", texto: "$1,500.00" }]);
    const cuerpo = cuerpoDeReporte("Ventas", "Matriz {{x}}", LUNES, contenido);
    expect(cuerpo).not.toContain("{{");
    expect(cuerpo).not.toContain("}}");
    expect(cuerpo).toContain("Cliente: Aceros");
    expect(cuerpo).toContain("y 2 filas más en el ERP.");
    expect(asuntoDeReporte("Ventas {{a}}", "Matriz", LUNES)).not.toContain("{{");
  });

  it("periodoDeReporte da el mes anterior completo para el mensual y los siete días anteriores para el semanal", () => {
    expect(periodoDeReporte("MENSUAL", LUNES)).toEqual({
      desde: "2026-11-01",
      hasta: "2026-11-30",
    });
    expect(periodoDeReporte("SEMANAL", LUNES)).toEqual({
      desde: "2026-11-30",
      hasta: "2026-12-06",
    });
    expect(periodoDeReporte("DIARIA", LUNES)).toEqual({
      desde: "2026-12-01",
      hasta: LUNES,
    });
  });
});
