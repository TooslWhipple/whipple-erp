import { describe, expect, it } from "vitest";

import { balanza } from "../dominio/balanza";
import type { CuentaContable, Poliza } from "../dominio/tipos";
import {
  arbolDeCuentas,
  conteoPorTipo,
  indicadoresDelCatalogo,
  padresPosibles,
} from "./agregados";

const MOMENTO = "2026-01-01T10:00:00-06:00";

function cuenta(
  id: string,
  codigo: string,
  nombre: string,
  datos: Partial<CuentaContable> = {},
): CuentaContable {
  return {
    id,
    codigo,
    nombre,
    tipo: "ACTIVO",
    naturaleza: "DEUDORA",
    rubro: "ACTIVO_CIRCULANTE",
    activa: true,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...datos,
  };
}

const PASIVO = {
  tipo: "PASIVO",
  naturaleza: "ACREEDORA",
  rubro: "PASIVO_CORTO_PLAZO",
} as const;

const CUENTAS = [
  cuenta("proveedores", "2101", "Proveedores", { ...PASIVO, padreId: "pasivo" }),
  cuenta("caja", "1101", "Caja", { padreId: "efectivo" }),
  cuenta("pasivo", "2100", "Pasivo a corto plazo", PASIVO),
  cuenta("efectivo", "1100", "Efectivo"),
  cuenta("bancos", "1102", "Bancos", { padreId: "efectivo" }),
];

const POLIZAS: Poliza[] = [
  {
    id: "p1",
    sucursalId: "suc-001",
    folio: "D-2026-0001",
    tipo: "DIARIO",
    fecha: "2026-03-01",
    concepto: "Compra",
    estado: "APLICADA",
    origen: "MANUAL",
    movimientos: [
      { cuentaId: "caja", cargo: 300, abono: 0 },
      { cuentaId: "bancos", cargo: 200, abono: 0 },
      { cuentaId: "proveedores", cargo: 0, abono: 500 },
    ],
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  },
];

const FILAS = balanza(POLIZAS, CUENTAS, "2026-12-07", "2026-12-07");

describe("arbolDeCuentas", () => {
  it("cuelga cada cuenta de su padre y toma el acumulado del padre de la balanza", () => {
    const arbol = arbolDeCuentas(FILAS, { plegadas: new Set() });
    expect(arbol.map((fila) => [fila.cuenta.codigo, fila.nivel, fila.saldo])).toEqual([
      ["1100", 1, 500],
      ["1101", 2, 300],
      ["1102", 2, 200],
      ["2100", 1, 500],
      ["2101", 2, 500],
    ]);
    expect(arbol.every((fila) => fila.visible)).toBe(true);
    expect(arbol[0].tieneHijas).toBe(true);
  });

  it("una cuenta plegada oculta sus hijas", () => {
    const arbol = arbolDeCuentas(FILAS, { plegadas: new Set(["efectivo"]) });
    const visibles = arbol
      .filter((fila) => fila.visible)
      .map((fila) => fila.cuenta.codigo);
    expect(visibles).toEqual(["1100", "2100", "2101"]);
    expect(arbol[0].plegada).toBe(true);
  });

  it("buscar una hija despliega a su padre y oculta lo demás", () => {
    const arbol = arbolDeCuentas(FILAS, {
      plegadas: new Set(["efectivo"]),
      busqueda: "bancos",
    });
    const visibles = arbol
      .filter((fila) => fila.visible)
      .map((fila) => fila.cuenta.codigo);
    expect(visibles).toEqual(["1100", "1102"]);
    expect(arbol[0].plegada).toBe(false);
  });

  it("busca por código y filtra por tipo", () => {
    const porCodigo = arbolDeCuentas(FILAS, { plegadas: new Set(), busqueda: "2101" });
    expect(
      porCodigo.filter((fila) => fila.visible).map((fila) => fila.cuenta.codigo),
    ).toEqual(["2100", "2101"]);
    const pasivos = arbolDeCuentas(FILAS, { plegadas: new Set(), tipo: "PASIVO" });
    expect(pasivos.map((fila) => fila.cuenta.codigo)).toEqual(["2100", "2101"]);
  });
});

describe("conteoPorTipo y padresPosibles", () => {
  it("cuenta por tipo", () => {
    expect(conteoPorTipo(CUENTAS)).toMatchObject({
      TODAS: 5,
      ACTIVO: 3,
      PASIVO: 2,
      GASTO: 0,
    });
  });

  it("ofrece como padre solo agrupadoras del mismo tipo", () => {
    expect(padresPosibles(CUENTAS, POLIZAS, "ACTIVO").map((c) => c.id)).toEqual([
      "efectivo",
    ]);
    expect(padresPosibles(CUENTAS, POLIZAS, "ACTIVO", "efectivo")).toEqual([]);
  });
});

describe("indicadoresDelCatalogo", () => {
  it("cuenta activas, inactivas, de sistema y subcuentas activas sin movimientos", () => {
    const catalogo = [
      ...CUENTAS,
      cuenta("fondo", "1105", "Fondo fijo", { padreId: "efectivo" }),
      cuenta("vieja", "1106", "Caja vieja", { padreId: "efectivo", activa: false }),
    ];
    expect(indicadoresDelCatalogo(catalogo, POLIZAS)).toEqual({
      total: 7,
      activas: 6,
      inactivas: 1,
      deSistema: 2,
      faltaDeSistema: true,
      subcuentasSinMovimientos: 1,
    });
  });
});
