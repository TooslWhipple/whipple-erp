import { describe, expect, it } from "vitest";

import { unaIndicacion, unaToma } from "./fixtures";
import {
  adherencia,
  horariosSugeridos,
  nivelDeAdherencia,
  tomasDeHoy,
  tomasEsperadasDelDia,
  vigente,
} from "./tratamiento";
import type { TomaRegistrada } from "./tipos";

const HOY = "2026-12-10";

/** Tomas de un día: las primeras `cuantas` de las tres de cada 8 horas. */
function tomasDelDia(
  fecha: string,
  cuantas: number,
  indicacionId = "ind-1",
): TomaRegistrada[] {
  return ["08:00", "16:00", "00:00"]
    .slice(0, cuantas)
    .map((hora, i) =>
      unaToma({ id: `${indicacionId}-${fecha}-${i}`, indicacionId, fecha, hora }),
    );
}

describe("horarios y tomas esperadas", () => {
  it("cada 8 horas son 3 tomas por día a las 08:00, 16:00 y 00:00", () => {
    const indicacion = unaIndicacion({ cadaHoras: 8 });
    expect(tomasEsperadasDelDia(indicacion, HOY)).toBe(3);
    expect(horariosSugeridos(indicacion)).toEqual(["08:00", "16:00", "00:00"]);
    expect(horariosSugeridos({ cadaHoras: 24 })).toEqual(["08:00"]);
    expect(horariosSugeridos({ cadaHoras: 6 })).toEqual([
      "08:00",
      "14:00",
      "20:00",
      "02:00",
    ]);
  });

  it("una que vence hoy aún espera tomas hoy; una vencida no", () => {
    expect(tomasEsperadasDelDia(unaIndicacion({ hasta: HOY }), HOY)).toBe(3);
    expect(tomasEsperadasDelDia(unaIndicacion({ hasta: "2026-12-09" }), HOY)).toBe(0);
  });

  it("una con `desde` futuro no es vigente", () => {
    expect(vigente(unaIndicacion({ desde: "2026-12-11" }), HOY)).toBe(false);
    expect(tomasEsperadasDelDia(unaIndicacion({ desde: "2026-12-11" }), HOY)).toBe(0);
  });
});

describe("tomas de hoy", () => {
  it("con la de las 16:00 registrada quedan pendientes la de las 08:00 y la de las 00:00", () => {
    const indicacion = unaIndicacion();
    const filas = tomasDeHoy([indicacion], [unaToma({ fecha: HOY, hora: "16:00" })], HOY);
    expect(filas.filter((f) => !f.registrada).map((f) => f.hora)).toEqual([
      "08:00",
      "00:00",
    ]);
    expect(filas.filter((f) => f.registrada).map((f) => f.hora)).toEqual(["16:00"]);
  });

  it("no incluye las indicaciones que no son vigentes", () => {
    expect(tomasDeHoy([unaIndicacion({ desde: "2026-12-11" })], [], HOY)).toEqual([]);
  });
});

describe("adherencia", () => {
  it("con 18 de 21 tomas en los 7 días anteriores es 85.7 % y verde; hoy no cuenta", () => {
    const tomas = [
      ...tomasDelDia("2026-12-03", 3),
      ...tomasDelDia("2026-12-04", 3),
      ...tomasDelDia("2026-12-05", 3),
      ...tomasDelDia("2026-12-06", 3),
      ...tomasDelDia("2026-12-07", 3),
      ...tomasDelDia("2026-12-08", 3),
      ...tomasDelDia("2026-12-09", 0),
      ...tomasDelDia(HOY, 3),
    ];
    const fraccion = adherencia([unaIndicacion()], tomas, HOY);
    expect(fraccion).toBeCloseTo(18 / 21, 5);
    expect(nivelDeAdherencia(fraccion)).toBe("verde");
  });

  it("con dos indicaciones, la de una no cuenta las tomas de la otra", () => {
    const una = unaIndicacion({ id: "ind-1" });
    const otra = unaIndicacion({ id: "ind-2" });
    const tomas = ["03", "04", "05", "06", "07", "08", "09"].flatMap((dia) =>
      tomasDelDia(`2026-12-${dia}`, 3, "ind-2"),
    );
    expect(adherencia([una], tomas, HOY)).toBe(0);
    expect(adherencia([otra], tomas, HOY)).toBe(1);
  });

  it("una que empieza hoy da null, y sin indicaciones también", () => {
    expect(adherencia([unaIndicacion({ desde: HOY })], [], HOY)).toBeNull();
    expect(adherencia([], [], HOY)).toBeNull();
  });

  it("no cuenta una toma fuera de los horarios sugeridos ni pasa de 100 %", () => {
    const tomas = [
      ...["03", "04", "05", "06", "07", "08", "09"].flatMap((dia) =>
        tomasDelDia(`2026-12-${dia}`, 3),
      ),
      unaToma({ id: "extra", fecha: "2026-12-09", hora: "12:00" }),
    ];
    expect(adherencia([unaIndicacion()], tomas, HOY)).toBe(1);
  });

  it("el nivel es verde desde el 80 %, ámbar debajo y nada sin medir", () => {
    expect(nivelDeAdherencia(0.8)).toBe("verde");
    expect(nivelDeAdherencia(0.79)).toBe("ambar");
    expect(nivelDeAdherencia(null)).toBeNull();
  });
});
