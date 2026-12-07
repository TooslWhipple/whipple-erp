import { describe, expect, it } from "vitest";

import {
  ESTADOS_CUMPLIMIENTO,
  conteoDelEstado,
  estadoDeCumplimiento,
  etiquetaPeriodo,
  fechaLimiteDe,
  periodosConVencimientoEntre,
  resumenDeCumplimiento,
} from "./cumplimiento";
import type { Obligacion } from "./tipos";

const MOMENTO = "2026-01-01T10:00:00-06:00";

type CambiosObligacion = Partial<Omit<Obligacion, "periodicidad" | "mesLimite">>;

function obligacion(cambios: CambiosObligacion = {}): Obligacion {
  return {
    id: "obl-1",
    nombre: "IVA mensual",
    periodicidad: "MENSUAL",
    diaLimite: 17,
    diasGracia: 0,
    responsableId: "usr-005",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...cambios,
  };
}

function obligacionAnual(mesLimite: number, cambios: CambiosObligacion = {}): Obligacion {
  return { ...obligacion(cambios), periodicidad: "ANUAL", mesLimite };
}

describe("fechaLimiteDe", () => {
  it("una mensual vence el mes siguiente a su periodo", () => {
    expect(fechaLimiteDe(obligacion(), "2026-11")).toBe("2026-12-17");
    expect(fechaLimiteDe(obligacion(), "2026-12")).toBe("2027-01-17");
  });

  it("una anual vence en su mes límite del año siguiente", () => {
    const anual = obligacionAnual(3, { diaLimite: 31 });
    expect(fechaLimiteDe(anual, "2025")).toBe("2026-03-31");
  });

  it("recorta el día límite al último día del mes", () => {
    expect(fechaLimiteDe(obligacion({ diaLimite: 31 }), "2026-01")).toBe("2026-02-28");
    expect(fechaLimiteDe(obligacion({ diaLimite: 31 }), "2026-03")).toBe("2026-04-30");
  });

  it("suma los días de gracia en días hábiles", () => {
    // El 5 de diciembre de 2026 es sábado: un día hábil de gracia lo lleva al lunes 7.
    expect(fechaLimiteDe(obligacion({ diaLimite: 5, diasGracia: 1 }), "2026-11")).toBe(
      "2026-12-07",
    );
  });
});

describe("estadoDeCumplimiento", () => {
  const iva = obligacion();

  it("a más de 3 días está a tiempo; de 0 a 3, en riesgo; vencida, atrasada", () => {
    expect(estadoDeCumplimiento(undefined, iva, "2026-11", "2026-12-13")).toBe(
      "A_TIEMPO",
    );
    expect(estadoDeCumplimiento(undefined, iva, "2026-11", "2026-12-14")).toBe(
      "EN_RIESGO",
    );
    expect(estadoDeCumplimiento(undefined, iva, "2026-11", "2026-12-17")).toBe(
      "EN_RIESGO",
    );
    expect(estadoDeCumplimiento(undefined, iva, "2026-11", "2026-12-18")).toBe(
      "ATRASADA",
    );
  });

  it("presentada es cumplida aunque la fecha ya haya pasado", () => {
    expect(
      estadoDeCumplimiento(
        { fechaPresentacion: "2026-12-20" },
        iva,
        "2026-11",
        "2027-02-01",
      ),
    ).toBe("CUMPLIDA");
    expect(estadoDeCumplimiento({}, iva, "2026-11", "2026-12-18")).toBe("ATRASADA");
  });
});

describe("resumenDeCumplimiento", () => {
  it("cuenta cada estado y el avance", () => {
    expect(
      resumenDeCumplimiento([
        "CUMPLIDA",
        "CUMPLIDA",
        "A_TIEMPO",
        "EN_RIESGO",
        "ATRASADA",
      ]),
    ).toEqual({
      total: 5,
      cumplidas: 2,
      aTiempo: 1,
      enRiesgo: 1,
      atrasadas: 1,
      avance: 0.4,
    });
    expect(resumenDeCumplimiento([]).avance).toBe(0);
  });

  it("da el conteo de cada estado desde el resumen", () => {
    const resumen = resumenDeCumplimiento(["CUMPLIDA", "ATRASADA", "ATRASADA"]);
    expect(
      ESTADOS_CUMPLIMIENTO.map((estado) => conteoDelEstado(resumen, estado)),
    ).toEqual([1, 0, 0, 2]);
  });
});

describe("periodosConVencimientoEntre", () => {
  it("da los periodos que vencen en el rango", () => {
    expect(periodosConVencimientoEntre(obligacion(), "2026-12-01", "2026-12-31")).toEqual(
      ["2026-11"],
    );
    expect(periodosConVencimientoEntre(obligacion(), "2026-10-01", "2026-12-31")).toEqual(
      ["2026-09", "2026-10", "2026-11"],
    );
    const anual = obligacionAnual(3, { diaLimite: 31 });
    expect(periodosConVencimientoEntre(anual, "2026-03-01", "2026-03-31")).toEqual([
      "2025",
    ]);
    expect(periodosConVencimientoEntre(anual, "2026-04-01", "2026-12-31")).toEqual([]);
  });

  it("rotula el periodo", () => {
    expect(etiquetaPeriodo("2026-11")).toBe("nov 2026");
    expect(etiquetaPeriodo("2025")).toBe("Ejercicio 2025");
  });
});
