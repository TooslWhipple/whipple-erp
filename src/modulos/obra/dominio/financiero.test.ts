import { describe, expect, it } from "vitest";

import type { Categoria } from "@/modulos/catalogos";
import type { CuentaBase, CuentaPorCobrar, CuentaPorPagar } from "@/modulos/finanzas";
import type { Proyecto } from "@/modulos/proyectos";

import { resumenFinanciero } from "./financiero";

const MOMENTO = "2026-01-01T09:00:00-06:00";
const HOY = "2026-06-15";

const proyecto: Proyecto = {
  id: "proy-1",
  sucursalId: "suc-001",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
  clave: "PRY-MTY-2026-0001",
  nombre: "Torre de prueba",
  clienteId: "cli-0001",
  responsableId: "usr-007",
  estado: "EN_CURSO",
  fechaInicio: "2026-01-01",
  subtotalVenta: 1_000_000,
  ivaVenta: 160_000,
  valorVenta: 1_160_000,
  presupuesto: { MATERIALES: 400_000, MANO_DE_OBRA: 300_000, OTROS: 100_000 },
};

function base(parcial: Partial<CuentaBase>): CuentaBase {
  const total = parcial.total ?? 1_000;
  const pagado = parcial.pagado ?? 0;
  return {
    id: "c",
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    folio: "F-1",
    descripcion: "Cuenta",
    fechaEmision: "2026-03-01",
    subtotal: total,
    iva: 0,
    total,
    pagado,
    saldo: total - pagado,
    moneda: "MXN",
    cancelada: false,
    proyectoId: "proy-1",
    origen: "MANUAL",
    ...parcial,
  };
}

const porCobrar = (parcial: Partial<CuentaPorCobrar>): CuentaPorCobrar => ({
  ...base(parcial),
  clienteId: "cli-0001",
});

const porPagar = (parcial: Partial<CuentaPorPagar>): CuentaPorPagar => ({
  ...base(parcial),
  proveedorId: "prov-0003",
  ...(parcial.clasificacion ? { clasificacion: parcial.clasificacion } : {}),
});

const categorias: Categoria[] = [
  {
    id: "cat-mat",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    nombre: "Cemento",
    tipo: "EGRESO",
    clasificacion: "MATERIALES",
    activa: true,
  },
  {
    id: "cat-sin",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    nombre: "Varios",
    tipo: "EGRESO",
    activa: true,
  },
];

describe("resumenFinanciero", () => {
  it("el ejercido suma lo pagado sin canceladas y el comprometido suma los totales", () => {
    const resumen = resumenFinanciero(
      proyecto,
      [],
      [
        porPagar({
          id: "a",
          total: 10_000,
          pagado: 4_000,
          clasificacion: "MANO_DE_OBRA",
        }),
        porPagar({ id: "b", total: 6_000, pagado: 6_000, clasificacion: "MANO_DE_OBRA" }),
        porPagar({
          id: "c",
          total: 9_000,
          pagado: 0,
          clasificacion: "MANO_DE_OBRA",
          cancelada: true,
        }),
      ],
      categorias,
      HOY,
    );
    expect(resumen.ejercido).toBe(10_000);
    expect(resumen.comprometido).toBe(16_000);
    const manoDeObra = resumen.porClasificacion.find(
      (r) => r.clasificacion === "MANO_DE_OBRA",
    );
    expect(manoDeObra).toEqual({
      clasificacion: "MANO_DE_OBRA",
      presupuesto: 300_000,
      ejercido: 10_000,
      comprometido: 16_000,
    });
  });

  it("una cuenta sin clasificación toma la de su categoría y después cae en Otros", () => {
    const resumen = resumenFinanciero(
      proyecto,
      [],
      [
        porPagar({ id: "a", total: 2_000, pagado: 2_000, categoriaId: "cat-mat" }),
        porPagar({ id: "b", total: 3_000, pagado: 1_000, categoriaId: "cat-sin" }),
        porPagar({ id: "c", total: 500, pagado: 500 }),
      ],
      categorias,
      HOY,
    );
    const de = (clasificacion: string) =>
      resumen.porClasificacion.find((r) => r.clasificacion === clasificacion);
    expect(de("MATERIALES")).toMatchObject({ ejercido: 2_000, comprometido: 2_000 });
    expect(de("OTROS")).toMatchObject({ ejercido: 1_500, comprometido: 3_500 });
    expect(de("MANO_DE_OBRA")).toMatchObject({ ejercido: 0, comprometido: 0 });
  });

  it("el flujo es cobrado menos pagado y el cobro sale de las cuentas por cobrar", () => {
    const resumen = resumenFinanciero(
      proyecto,
      [
        porCobrar({ id: "x", total: 50_000, pagado: 30_000 }),
        porCobrar({
          id: "y",
          total: 20_000,
          pagado: 0,
          fechaVencimiento: "2026-05-01",
        }),
        porCobrar({ id: "z", total: 99_000, pagado: 0, cancelada: true }),
      ],
      [porPagar({ id: "a", total: 40_000, pagado: 12_500, clasificacion: "MATERIALES" })],
      categorias,
      HOY,
    );
    expect(resumen.facturado).toBe(70_000);
    expect(resumen.cobrado).toBe(30_000);
    expect(resumen.saldoPorCobrar).toBe(40_000);
    expect(resumen.vencidoPorCobrar).toBe(20_000);
    expect(resumen.flujo).toBe(17_500);
  });

  it("una cuenta de otro proyecto no cuenta", () => {
    const resumen = resumenFinanciero(
      proyecto,
      [porCobrar({ id: "x", total: 50_000, pagado: 50_000, proyectoId: "proy-2" })],
      [
        porPagar({
          id: "a",
          total: 40_000,
          pagado: 40_000,
          clasificacion: "MATERIALES",
          proyectoId: "proy-2",
        }),
        porPagar({ id: "b", total: 1_000, pagado: 1_000, proyectoId: undefined }),
      ],
      categorias,
      HOY,
    );
    expect(resumen.cobrado).toBe(0);
    expect(resumen.ejercido).toBe(0);
    expect(resumen.comprometido).toBe(0);
  });

  it("solo suma cuentas en MXN y cuenta cuántas quedan fuera por moneda", () => {
    const resumen = resumenFinanciero(
      proyecto,
      [
        porCobrar({ id: "x", total: 50_000, pagado: 30_000 }),
        porCobrar({ id: "y", total: 8_000, pagado: 8_000, moneda: "USD" }),
        porCobrar({ id: "z", total: 5_000, pagado: 0, moneda: "USD", cancelada: true }),
      ],
      [
        porPagar({ id: "a", total: 40_000, pagado: 12_500, clasificacion: "MATERIALES" }),
        porPagar({
          id: "b",
          total: 3_000,
          pagado: 1_000,
          clasificacion: "MATERIALES",
          moneda: "USD",
        }),
      ],
      categorias,
      HOY,
    );
    expect(resumen.facturado).toBe(50_000);
    expect(resumen.cobrado).toBe(30_000);
    expect(resumen.ejercido).toBe(12_500);
    expect(resumen.comprometido).toBe(40_000);
    expect(resumen.flujo).toBe(17_500);
    expect(
      resumen.porClasificacion.find((r) => r.clasificacion === "MATERIALES"),
    ).toMatchObject({ ejercido: 12_500, comprometido: 40_000 });
    expect(resumen.fueraDeMoneda).toBe(2);
  });

  it("venta, presupuesto, rentabilidad y margen salen del proyecto", () => {
    const resumen = resumenFinanciero(proyecto, [], [], categorias, HOY);
    expect(resumen).toMatchObject({
      venta: 1_160_000,
      presupuesto: 800_000,
      rentabilidad: 200_000,
      margen: 0.2,
    });
  });
});
