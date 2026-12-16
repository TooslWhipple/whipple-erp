import { describe, expect, it } from "vitest";

import { crearCambio, crearContrato, crearLocal } from "./fixtures";
import { INPC_ANUAL, inpcDe } from "./inpc";
import {
  aplicarRegla,
  errorDeRegla,
  heredarRegla,
  incrementoPct,
  localesPorActualizar,
  proponerCambio,
  repricingAlLiberar,
  ultimoAnioAplicado,
} from "./precios";
import type { ReglaActualizacion } from "./tipos";

const FIJO_4: ReglaActualizacion = {
  tipo: "VALOR_FIJO",
  porcentajeFijo: 4,
  cuando: "ANIVERSARIO",
  modo: "AUTOMATICO",
};

describe("INPC", () => {
  it("un año de la tabla da su valor", () => {
    expect(inpcDe(2024)).toBe(4.21);
  });

  it("un año sin INPC usa el último conocido", () => {
    expect(inpcDe(2030)).toBe(INPC_ANUAL[2027]);
  });

  it("un año anterior a la tabla usa el primero", () => {
    expect(inpcDe(2015)).toBe(INPC_ANUAL[2021]);
  });
});

describe("reglas", () => {
  it("incremento según el tipo y redondeo al peso", () => {
    const inpcMas2: ReglaActualizacion = {
      tipo: "INPC_PTS",
      puntos: 2,
      cuando: "ENERO",
      modo: "AUTOMATICO",
    };
    expect(incrementoPct(inpcMas2, 3.64)).toBeCloseTo(5.64);
    expect(aplicarRegla(10_000, inpcMas2, 3.64)).toBe(10_564);
    expect(aplicarRegla(10_001, FIJO_4, 0)).toBe(10_401);
  });

  it("heredar conserva el cuándo del local", () => {
    const deLaPlaza: ReglaActualizacion = {
      tipo: "INPC",
      cuando: "ENERO",
      modo: "SEMIAUTOMATICO",
    };
    expect(heredarRegla(FIJO_4, deLaPlaza)).toEqual({
      tipo: "INPC",
      cuando: "ANIVERSARIO",
      modo: "SEMIAUTOMATICO",
    });
  });

  it("valida los parámetros", () => {
    expect(errorDeRegla(FIJO_4)).toBeNull();
    expect(errorDeRegla({ ...FIJO_4, porcentajeFijo: 0 })).toMatch(/porcentaje fijo/);
    expect(
      errorDeRegla({ tipo: "INPC_PTS", puntos: 11, cuando: "ENERO", modo: "AUTOMATICO" }),
    ).toMatch(/puntos/);
  });
});

describe("repricing al liberar", () => {
  it("un local rentado tres años con 4% fijo sale con tres incrementos encadenados", () => {
    const local = crearLocal({ estatus: "OCUPADO", regla: FIJO_4 });
    const repricing = repricingAlLiberar(local, [], "2026-12-13");
    expect(repricing.pasos.map((p) => [p.anio, p.precio, p.minimo])).toEqual([
      [2024, 10_400, 9_360],
      [2025, 10_816, 9_734],
      [2026, 11_249, 10_123],
    ]);
    expect(repricing.precioFinal).toBe(11_249);
    expect(repricing.minimoFinal).toBe(10_123);
  });

  it("parte del último cambio aprobado; los rechazados no cuentan", () => {
    const local = crearLocal({ regla: FIJO_4 });
    const cambios = [
      crearCambio({ id: "a", anio: 2025, estado: "APROBADO" }),
      crearCambio({ id: "b", anio: 2026, estado: "RECHAZADO" }),
    ];
    expect(ultimoAnioAplicado(local, cambios)).toBe(2025);
    expect(repricingAlLiberar(local, cambios, "2026-12-13").pasos).toHaveLength(1);
  });

  it("si el último año aplicado es el de la liberación no hay incrementos", () => {
    const local = crearLocal({ regla: FIJO_4 });
    const cambios = [crearCambio({ anio: 2026, estado: "APROBADO" })];
    const repricing = repricingAlLiberar(local, cambios, "2026-12-13");
    expect(repricing.pasos).toEqual([]);
    expect(repricing.precioFinal).toBe(local.precioVigente);
  });
});

describe("propuesta anual", () => {
  it("la lista nueva nunca queda bajo el mínimo nuevo", () => {
    const local = crearLocal({
      precioVigente: 9_000,
      precioMinimo: 9_000,
      regla: FIJO_4,
    });
    const propuesta = proponerCambio(local, 2026);
    expect(propuesta).toMatchObject({
      precioPropuesto: 9_360,
      minimoPropuesto: 9_360,
      variacionPct: 4,
    });
  });
});

describe("locales por actualizar", () => {
  const FECHA = "2026-12-13";
  const conContrato = crearLocal({ id: "loc-a", estatus: "OCUPADO" });
  const vencido = crearLocal({ id: "loc-b", estatus: "OCUPADO" });
  const rechazado = crearLocal({ id: "loc-c" });
  const libre = crearLocal({ id: "loc-d" });
  const contratos = [
    crearContrato({ id: "ctr-a", localId: "loc-a" }),
    crearContrato({ id: "ctr-b", localId: "loc-b", fin: "2026-10-31" }),
  ];
  const cambios = [crearCambio({ localId: "loc-c", anio: 2026, estado: "RECHAZADO" })];

  it("solo entra el que no tiene contrato vigente ni cambio del año", () => {
    expect(
      localesPorActualizar(
        [conContrato, vencido, rechazado, libre],
        contratos,
        cambios,
        FECHA,
      ).map((l) => l.id),
    ).toEqual(["loc-d"]);
  });

  it("un cambio de otro año no lo excluye", () => {
    expect(
      localesPorActualizar(
        [libre],
        [],
        [crearCambio({ localId: "loc-d", anio: 2025, estado: "APROBADO" })],
        FECHA,
      ),
    ).toHaveLength(1);
  });
});
