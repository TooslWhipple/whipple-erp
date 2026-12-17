import { describe, expect, it } from "vitest";

import {
  diferenciaEnMinutos,
  esHoraValida,
  horaDe,
  minutosDe,
  sumarMinutos,
} from "./horario";

describe("horario", () => {
  it("suma minutos cruzando la hora", () => {
    expect(sumarMinutos("11:50", 25)).toBe("12:15");
  });

  it("resta dos horas en minutos", () => {
    expect(diferenciaEnMinutos("09:30", "10:05")).toBe(35);
    expect(diferenciaEnMinutos("10:05", "09:30")).toBe(-35);
  });

  it("limita la hora a 23:59", () => {
    expect(horaDe(2000)).toBe("23:59");
    expect(horaDe(-5)).toBe("00:00");
  });

  it("rechaza una hora que no es HH:MM válida", () => {
    expect(() => minutosDe("25:00")).toThrow(/no es válida/);
    expect(() => minutosDe("9:00")).toThrow();
    expect(minutosDe("09:00")).toBe(540);
    expect(esHoraValida("23:59")).toBe(true);
    expect(esHoraValida("24:00")).toBe(false);
  });
});
