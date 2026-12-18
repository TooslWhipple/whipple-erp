import { describe, expect, it } from "vitest";

import type { CuentaPorCobrar } from "@/modulos/finanzas";
import {
  TIPO_ORIGEN_RENTA,
  semillaContratos,
  semillaLocales,
  semillaPlazas,
  type OcupacionMensual,
} from "@/modulos/inmuebles";

import { HOY } from "./fixtures";
import {
  carteraPorPlaza,
  esDelNorte,
  rentasContraMinimo,
  serieDeOcupacion,
} from "./plazas";

const plazas = semillaPlazas(HOY);
const locales = semillaLocales(HOY);
const contratos = semillaContratos(HOY);

function mes(
  plazaId: string,
  mesDe: string,
  ocupados: number,
  total = 10,
): OcupacionMensual {
  return {
    id: `ocm-${plazaId}-${mesDe}`,
    sucursalId: "suc-001",
    plazaId,
    mes: mesDe,
    locales: total,
    ocupados,
    creadoEn: "2026-12-01T06:00:00-06:00",
    actualizadoEn: "2026-12-01T06:00:00-06:00",
  };
}

function cuentaDeRenta(
  contratoId: string,
  saldo: number,
  fechaVencimiento: string,
): CuentaPorCobrar {
  return {
    id: `cxc-${contratoId}-${fechaVencimiento}`,
    sucursalId: "suc-001",
    clienteId: "cli-0001",
    folio: "R-1",
    descripcion: "Renta",
    fechaEmision: "2026-11-01",
    fechaVencimiento,
    subtotal: saldo,
    iva: 0,
    total: saldo,
    pagado: 0,
    saldo,
    moneda: "MXN",
    cancelada: false,
    origen: TIPO_ORIGEN_RENTA,
    origenId: `${contratoId}:${fechaVencimiento.slice(0, 7)}`,
    creadoEn: "2026-11-01T09:00:00-06:00",
    actualizadoEn: "2026-11-01T09:00:00-06:00",
  };
}

describe("región norte", () => {
  it("son las plazas de Nuevo León y Coahuila", () => {
    const delNorte = plazas.filter(esDelNorte);
    expect(new Set(delNorte.map((p) => p.estado))).toEqual(
      new Set(["Nuevo León", "Coahuila"]),
    );
    expect(plazas.filter((p) => !esDelNorte(p)).map((p) => p.estado)).not.toContain(
      "Nuevo León",
    );
    expect(esDelNorte({ estado: "Jalisco" })).toBe(false);
  });
});

describe("serie histórica de ocupación", () => {
  const historico = [
    mes("plz-a", "2026-11", 8),
    mes("plz-b", "2026-11", 4),
    mes("plz-a", "2026-10", 6),
    mes("plz-b", "2026-10", 5),
    mes("plz-c", "2026-10", 10),
  ];

  it("suma ocupados y locales de las plazas pedidas, mes por mes y en orden", () => {
    expect(serieDeOcupacion(historico, ["plz-a", "plz-b"])).toEqual([
      { mes: "2026-10", ocupados: 11, locales: 20, fraccion: 0.55 },
      { mes: "2026-11", ocupados: 12, locales: 20, fraccion: 0.6 },
    ]);
  });

  it("sin plazas pedidas no hay serie", () => {
    expect(serieDeOcupacion(historico, [])).toEqual([]);
  });
});

describe("estado de las plazas", () => {
  it("las rentas contra el mínimo van de la más apretada a la más holgada", () => {
    const rentas = rentasContraMinimo(plazas, locales, contratos, HOY);
    expect(rentas.length).toBeGreaterThan(0);
    const margenes = rentas.map((r) => r.comparacion.diferenciaPct);
    expect(margenes).toEqual(margenes.toSorted((a, b) => a - b));
    expect(rentas.every((r) => r.local.estatus === "OCUPADO")).toBe(true);
  });

  it("la cartera llega a su plaza por el contrato y separa lo vencido", () => {
    const [primero, segundo] = contratos.filter((c) => c.estado === "VIGENTE");
    const cuentas = [
      cuentaDeRenta(primero.id, 1000, "2026-11-05"),
      cuentaDeRenta(primero.id, 500, "2026-12-20"),
      cuentaDeRenta(segundo.id, 300, "2026-12-20"),
    ];
    const cartera = carteraPorPlaza(cuentas, plazas, locales, contratos, HOY);
    const plazaDe = (contratoId: string) => {
      const localId = contratos.find((c) => c.id === contratoId)?.localId;
      return locales.find((l) => l.id === localId)?.plazaId;
    };
    const total = cartera.reduce((suma, fila) => suma + fila.saldo, 0);
    expect(total).toBe(1800);
    const dePrimero = cartera.find((f) => f.plaza.id === plazaDe(primero.id));
    expect(dePrimero?.vencido).toBe(1000);
    expect(cartera.map((f) => f.saldo)).toEqual(
      cartera.map((f) => f.saldo).toSorted((a, b) => b - a),
    );
  });
});
