import { describe, expect, it } from "vitest";

import { AGENDAR_VACIO, entradaDeCita, esquemaAgendar } from "./esquemas";

const VALIDO = {
  medicoId: "med-0001",
  fecha: "2026-12-09",
  hora: "09:30",
  motivo: "Revisión general",
};

function mensajes(valores: Record<string, string>): string[] {
  const resultado = esquemaAgendar.safeParse(valores);
  return resultado.success ? [] : resultado.error.issues.map((i) => i.message);
}

describe("agendar una cita", () => {
  it("acepta médico, fecha, hora y motivo", () => {
    expect(esquemaAgendar.safeParse(VALIDO).success).toBe(true);
    expect(entradaDeCita(VALIDO)).toEqual(VALIDO);
  });

  it("el formulario vacío exige todo", () => {
    expect(mensajes(AGENDAR_VACIO)).toEqual([
      "Elige un médico.",
      "Elige la fecha.",
      "Elige uno de los horarios.",
      "Escribe el motivo con al menos 3 caracteres.",
    ]);
  });

  it("rechaza una hora que no es «HH:MM»", () => {
    expect(mensajes({ ...VALIDO, hora: "9:30" })).toEqual(["Elige uno de los horarios."]);
    expect(mensajes({ ...VALIDO, hora: "25:00" })).toEqual([
      "Elige uno de los horarios.",
    ]);
  });

  it("el motivo pide 3 caracteres, sin contar espacios de los lados", () => {
    expect(mensajes({ ...VALIDO, motivo: " ab " })).toHaveLength(1);
    expect(mensajes({ ...VALIDO, motivo: "abc" })).toEqual([]);
  });
});
