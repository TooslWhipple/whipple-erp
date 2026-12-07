import { describe, expect, it } from "vitest";

import type { Categoria } from "@/modulos/catalogos";
import type { CuentaPorCobrar, CuentaPorPagar } from "@/modulos/finanzas";
import type { Proyecto } from "@/modulos/proyectos";
import { TASA_IVA } from "@/nucleo/dinero";

import { SIN_CATEGORIA, resultadoPorProyecto } from "./resultado-por-proyecto";

const MOMENTO = "2026-01-01T10:00:00-06:00";

function proyecto(id: string, clave: string): Proyecto {
  return {
    id,
    sucursalId: "suc-001",
    clave,
    nombre: `Proyecto ${clave}`,
    clienteId: "cli-1",
    responsableId: "usr-007",
    estado: "EN_CURSO",
    fechaInicio: "2026-01-01",
    subtotalVenta: 0,
    ivaVenta: 0,
    valorVenta: 0,
    presupuesto: { MATERIALES: 0, MANO_DE_OBRA: 0, OTROS: 0 },
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

const BASE = {
  sucursalId: "suc-001",
  descripcion: "x",
  fechaEmision: "2026-06-10",
  moneda: "MXN" as const,
  cancelada: false,
  origen: "MANUAL" as const,
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

function importes(subtotal: number, pagado: number) {
  const iva = subtotal * TASA_IVA;
  return { subtotal, iva, total: subtotal + iva, pagado, saldo: subtotal + iva - pagado };
}

function cobrar(
  id: string,
  proyectoId: string,
  subtotal: number,
  pagado: number,
  cambios: Partial<CuentaPorCobrar> = {},
): CuentaPorCobrar {
  return {
    ...BASE,
    ...importes(subtotal, pagado),
    id,
    folio: id,
    clienteId: "cli-1",
    proyectoId,
    ...cambios,
  };
}

function pagar(
  id: string,
  proyectoId: string,
  subtotal: number,
  pagado: number,
  cambios: Partial<CuentaPorPagar> = {},
): CuentaPorPagar {
  return {
    ...BASE,
    ...importes(subtotal, pagado),
    id,
    folio: id,
    proveedorId: "prov-1",
    proyectoId,
    ...cambios,
  };
}

const CATEGORIAS: Categoria[] = [
  {
    id: "cat-mat",
    nombre: "Materiales",
    tipo: "EGRESO",
    clasificacion: "MATERIALES",
    activa: true,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  },
];

describe("resultadoPorProyecto", () => {
  const proyectos = [
    proyecto("p2", "PRY-B"),
    proyecto("p1", "PRY-A"),
    proyecto("p3", "PRY-C"),
  ];
  const resultado = resultadoPorProyecto(
    proyectos,
    [
      cobrar("cxc-1", "p1", 10_000, 5_800),
      cobrar("cxc-usd", "p1", 99_000, 0, { moneda: "USD" }),
      cobrar("cxc-cancelada", "p1", 50_000, 0, { cancelada: true }),
      cobrar("cxc-fuera", "p1", 7_000, 0, { fechaEmision: "2026-08-01" }),
      cobrar("cxc-2", "p2", 2_000, 0),
    ],
    [
      pagar("cxp-1", "p1", 4_000, 4_640, { categoriaId: "cat-mat" }),
      pagar("cxp-2", "p1", 1_000, 0),
      pagar("cxp-3", "p2", 3_000, 0),
    ],
    CATEGORIAS,
    "2026-06-01",
    "2026-06-30",
  );

  it("calcula ingreso, egreso, utilidad y margen sobre el subtotal", () => {
    const p1 = resultado.find((renglon) => renglon.proyectoId === "p1");
    expect(p1).toMatchObject({
      ingreso: 10_000,
      egreso: 5_000,
      utilidad: 5_000,
      margen: 0.5,
      cobrado: 5_800,
      pagado: 4_640,
    });
  });

  it("no suma las cuentas en dólares, las canceladas ni las de otro periodo", () => {
    expect(resultado.find((renglon) => renglon.proyectoId === "p1")?.ingreso).toBe(
      10_000,
    );
  });

  it("margen negativo con pérdida, ordena por clave y omite proyectos sin cuentas", () => {
    expect(resultado.map((renglon) => renglon.clave)).toEqual(["PRY-A", "PRY-B"]);
    expect(resultado[1]).toMatchObject({ utilidad: -1_000, margen: -0.5 });
  });

  it("desglosa por categoría dentro de cada proyecto", () => {
    expect(resultado[0].categorias).toEqual([
      { categoriaId: null, nombre: SIN_CATEGORIA, tipo: "INGRESO", monto: 10_000 },
      { categoriaId: "cat-mat", nombre: "Materiales", tipo: "EGRESO", monto: 4_000 },
      { categoriaId: null, nombre: SIN_CATEGORIA, tipo: "EGRESO", monto: 1_000 },
    ]);
  });
});
