import { describe, expect, it } from "vitest";

import { esquemaReporte, formularioDeReporte, type ReporteFormulario } from "./esquemas";

const VALIDO: ReporteFormulario = {
  ...formularioDeReporte(undefined),
  nombre: "Ventas del equipo",
  tipo: "ventas-por-vendedor",
  destinatarioIds: ["usr-001"],
};

function errores(valores: ReporteFormulario): Record<string, string> {
  const resultado = esquemaReporte.safeParse(valores);
  return resultado.success
    ? {}
    : Object.fromEntries(
        resultado.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
      );
}

describe("esquema del diálogo de reporte programado", () => {
  it("un reporte completo es válido y sale como entrada de servicio", () => {
    const resultado = esquemaReporte.safeParse(VALIDO);
    expect(resultado.success).toBe(true);
    expect(resultado.data?.diaDeSemana).toBe(1);
  });

  it("rechaza nombre vacío, hora «25:00» y sin destinatarios, con su mensaje por campo", () => {
    expect(
      errores({ ...VALIDO, nombre: " ", hora: "25:00", destinatarioIds: [] }),
    ).toEqual({
      nombre: "Escribe el nombre del reporte.",
      hora: "Escribe la hora en formato HH:MM, de 00:00 a 23:59.",
      destinatarioIds: "Elige al menos un destinatario.",
    });
  });

  it("rechaza un semanal sin día y un mensual con día 32", () => {
    expect(errores({ ...VALIDO, frecuencia: "SEMANAL", diaDeSemana: "" })).toEqual({
      diaDeSemana: "Elige el día de la semana.",
    });
    expect(errores({ ...VALIDO, frecuencia: "MENSUAL", diaDelMes: 32 })).toEqual({
      diaDelMes: "El día del mes va de 1 a 31.",
    });
  });

  it("un día vacío en otra frecuencia no estorba", () => {
    expect(errores({ ...VALIDO, diaDeSemana: "", diaDelMes: "" })).toEqual({});
  });
});
