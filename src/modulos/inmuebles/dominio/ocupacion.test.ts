import { describe, expect, it } from "vitest";

import { crearContrato, crearLocal, crearPlaza } from "./fixtures";
import {
  categoriaLocal,
  contratoPorVencer,
  contratoVigenteDe,
  ocupacion,
  ocupacionDeConjunto,
  proximosVencimientos,
  rangoDePlaza,
  rangoOcupacion,
  resumirPlaza,
} from "./ocupacion";

const HOY = "2026-12-13";

const ocupado = crearLocal({ estatus: "OCUPADO", clienteId: "cli-0001" });

describe("categoría del local", () => {
  it("un local con contrato que vence en 60 días sale POR_VENCER", () => {
    const contrato = crearContrato({ fin: "2027-02-11" });
    expect(categoriaLocal(ocupado, [contrato], HOY)).toBe("POR_VENCER");
  });

  it("un local con contrato vigente ya vencido también sale POR_VENCER", () => {
    const contrato = crearContrato({ fin: "2026-11-30" });
    expect(contratoVigenteDe(ocupado.id, [contrato], HOY)).toBe(contrato);
    expect(categoriaLocal(ocupado, [contrato], HOY)).toBe("POR_VENCER");
  });

  it("un local con una renovación EN_FIRMA posterior no sale POR_VENCER", () => {
    const actual = crearContrato({ fin: "2027-01-20" });
    const renovacion = crearContrato({
      id: "ctr-2",
      estado: "EN_FIRMA",
      inicio: "2027-01-21",
      fin: "2030-01-20",
      contratoAnteriorId: actual.id,
    });
    expect(contratoPorVencer(actual, [actual, renovacion], HOY)).toBe(false);
    expect(categoriaLocal(ocupado, [actual, renovacion], HOY)).toBe("RENTADO");
  });

  it("un contrato que vence en más de 90 días deja el local RENTADO", () => {
    expect(categoriaLocal(ocupado, [crearContrato()], HOY)).toBe("RENTADO");
  });

  it("disponible, en cotización y preventa se respetan", () => {
    expect(categoriaLocal(crearLocal(), [], HOY)).toBe("DISPONIBLE");
    expect(categoriaLocal(crearLocal({ estatus: "EN_COTIZACION" }), [], HOY)).toBe(
      "EN_COTIZACION",
    );
    expect(categoriaLocal(crearLocal({ estatus: "PREVENTA" }), [], HOY)).toBe("PREVENTA");
  });

  it("un contrato que aún no empieza no es el vigente", () => {
    expect(
      contratoVigenteDe(ocupado.id, [crearContrato({ inicio: "2027-01-01" })], HOY),
    ).toBeUndefined();
  });
});

describe("ocupación y rango", () => {
  const locales = Array.from({ length: 10 }, (_, i) =>
    crearLocal({ id: `loc-${i}`, estatus: i < 9 ? "OCUPADO" : "DISPONIBLE" }),
  );

  it("una plaza con 9 de 10 ocupados sale en rango ALTA", () => {
    expect(ocupacion(locales)).toBeCloseTo(0.9);
    expect(rangoDePlaza(crearPlaza(), locales)).toBe("ALTA");
  });

  it("umbrales de 75% y 90%", () => {
    expect(rangoOcupacion(0.89)).toBe("MEDIA");
    expect(rangoOcupacion(0.75)).toBe("MEDIA");
    expect(rangoOcupacion(0.74)).toBe("BAJA");
  });

  it("una plaza en preventa no tiene rango", () => {
    expect(rangoDePlaza(crearPlaza({ estatus: "PREVENTA" }), locales)).toBeNull();
  });

  it("una plaza sin locales tiene ocupación cero", () => {
    expect(ocupacion([])).toBe(0);
  });

  it("la ocupación de un conjunto cuenta solo plazas en operación", () => {
    const preventa = crearPlaza({ id: "plz-2", estatus: "PREVENTA" });
    const dePreventa = Array.from({ length: 10 }, (_, i) =>
      crearLocal({ id: `pre-${i}`, plazaId: "plz-2", estatus: "PREVENTA" }),
    );
    expect(
      ocupacionDeConjunto([crearPlaza(), preventa], [...locales, ...dePreventa]),
    ).toBeCloseTo(0.9);
  });
});

describe("resumen y vencimientos", () => {
  it("resume la plaza y ordena los vencimientos del más próximo", () => {
    const a = crearLocal({ id: "loc-a", codigo: "A", estatus: "OCUPADO", areaM2: 50 });
    const b = crearLocal({ id: "loc-b", codigo: "B", estatus: "OCUPADO", areaM2: 50 });
    const c = crearLocal({ id: "loc-c", codigo: "C" });
    const contratos = [
      crearContrato({
        id: "ctr-a",
        localId: "loc-a",
        fin: "2027-02-01",
        rentaMensual: 10_000,
      }),
      crearContrato({
        id: "ctr-b",
        localId: "loc-b",
        fin: "2026-12-01",
        rentaMensual: 5_000,
      }),
    ];
    const resumen = resumirPlaza(crearPlaza(), [a, b, c], contratos, HOY);
    expect(resumen).toMatchObject({
      total: 3,
      rentados: 2,
      disponibles: 1,
      porVencer: 2,
      rango: "BAJA",
      rentaPromedioM2: 150,
    });
    expect(
      proximosVencimientos([a, b, c], contratos, HOY).map((v) => [v.local.id, v.dias]),
    ).toEqual([
      ["loc-b", -12],
      ["loc-a", 50],
    ]);
  });
});
