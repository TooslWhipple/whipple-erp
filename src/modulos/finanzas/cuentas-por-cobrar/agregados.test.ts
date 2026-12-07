import { describe, expect, it } from "vitest";

import { SIN_FILTROS } from "../comun/filtros";
import { estadoDeCuenta } from "../dominio/cuentas";
import type { CuentaPorCobrar } from "../dominio/tipos";
import { semillaCuentasPorCobrar } from "../datos/semillas";
import { conteoPestanas, filtrarCuentas, historialDeCuenta } from "./agregados";

const HOY = "2026-12-07";

function cuenta(id: string, cambios: Partial<CuentaPorCobrar>): CuentaPorCobrar {
  return {
    id,
    creadoEn: "2026-10-01T09:00:00",
    actualizadoEn: "2026-10-01T09:00:00",
    sucursalId: "suc-001",
    folio: id,
    descripcion: "Prueba",
    fechaEmision: "2026-10-01",
    fechaVencimiento: "2026-12-31",
    subtotal: 1000,
    iva: 0,
    total: 1000,
    pagado: 0,
    saldo: 1000,
    moneda: "MXN",
    cancelada: false,
    origen: "MANUAL",
    clienteId: "cli-A",
    ...cambios,
  };
}

const CUENTAS: CuentaPorCobrar[] = [
  cuenta("vencida-A", { fechaVencimiento: "2026-11-01", proyectoId: "proy-1" }),
  cuenta("vencida-B", { fechaVencimiento: "2026-11-15", clienteId: "cli-B" }),
  cuenta("parcial-A", {
    pagado: 400,
    saldo: 600,
    proyectoId: "proy-1",
    fechaEmision: "2026-11-20",
  }),
  cuenta("pagada-A", { pagado: 1000, saldo: 0, proyectoId: "proy-1" }),
  cuenta("pendiente-A", { proyectoId: "proy-2" }),
  cuenta("cancelada-A", { cancelada: true, proyectoId: "proy-1" }),
];

describe("filtrarCuentas", () => {
  it("combina estado derivado, cliente, proyecto y rango de fechas", () => {
    const ids = (filtros: Parameters<typeof filtrarCuentas>[1]) =>
      filtrarCuentas(CUENTAS, filtros, HOY).map((c) => c.id);

    expect(ids({ ...SIN_FILTROS, estado: "VENCIDA" })).toEqual([
      "vencida-A",
      "vencida-B",
    ]);
    expect(ids({ ...SIN_FILTROS, estado: "VENCIDA", terceroId: "cli-A" })).toEqual([
      "vencida-A",
    ]);
    expect(ids({ ...SIN_FILTROS, proyectoId: "proy-1" })).toEqual([
      "vencida-A",
      "parcial-A",
      "pagada-A",
    ]);
    expect(
      ids({ ...SIN_FILTROS, proyectoId: "proy-1", emision: { desde: "2026-11-01" } }),
    ).toEqual(["parcial-A"]);
    expect(
      ids({ ...SIN_FILTROS, vencimiento: { desde: "2026-11-10", hasta: "2026-11-30" } }),
    ).toEqual(["vencida-B"]);
    expect(ids({ ...SIN_FILTROS, estado: "CANCELADA" })).toEqual(["cancelada-A"]);
  });

  it("una cuenta sin vencimiento queda fuera si se filtra por vencimiento", () => {
    const sinVencimiento = cuenta("sin", { fechaVencimiento: undefined });
    expect(
      filtrarCuentas(
        [sinVencimiento],
        { ...SIN_FILTROS, vencimiento: { hasta: "2027-12-31" } },
        HOY,
      ),
    ).toEqual([]);
  });
});

describe("conteoPestanas", () => {
  it("los conteos cuadran con el total sin canceladas", () => {
    const conteo = conteoPestanas(CUENTAS, SIN_FILTROS, HOY);
    expect(conteo).toEqual({
      TODAS: 5,
      PENDIENTE: 1,
      PARCIAL: 1,
      VENCIDA: 2,
      PAGADA: 1,
      CANCELADA: 1,
    });
    expect(conteo.PENDIENTE + conteo.PARCIAL + conteo.VENCIDA + conteo.PAGADA).toBe(
      conteo.TODAS,
    );
  });

  it("en la semilla, cada pestaña cuenta lo mismo que filtra y la suma cuadra", () => {
    const semilla = semillaCuentasPorCobrar(HOY);
    const filtros = {
      ...SIN_FILTROS,
      proyectoId: semilla.find((c) => c.proyectoId)?.proyectoId,
    };
    const conteo = conteoPestanas(semilla, filtros, HOY);
    for (const estado of [
      "PENDIENTE",
      "PARCIAL",
      "VENCIDA",
      "PAGADA",
      "CANCELADA",
    ] as const) {
      expect(filtrarCuentas(semilla, { ...filtros, estado }, HOY)).toHaveLength(
        conteo[estado],
      );
    }
    expect(filtrarCuentas(semilla, filtros, HOY)).toHaveLength(conteo.TODAS);
    expect(
      filtrarCuentas(semilla, filtros, HOY).every(
        (c) => estadoDeCuenta(c, HOY) !== "CANCELADA",
      ),
    ).toBe(true);
  });
});

describe("historialDeCuenta", () => {
  it("ordena emisión, cobros y seguimientos por fecha", () => {
    const base = cuenta("x", {});
    const historial = historialDeCuenta(
      base,
      [
        {
          id: "pag-2",
          creadoEn: "",
          actualizadoEn: "",
          sucursalId: "suc-001",
          tipo: "COBRO",
          cuentaId: "x",
          monto: 10,
          fecha: "2026-10-20",
          metodo: "EFECTIVO",
          registradoPor: "usr-001",
        },
      ],
      [
        {
          id: "seg-1",
          creadoEn: "2026-10-05T10:00:00",
          actualizadoEn: "2026-10-05T10:00:00",
          sucursalId: "suc-001",
          cuentaId: "x",
          tipo: "LLAMADA",
          resultado: "CONTACTADO",
          descripcion: "Llamada",
          registradoPor: "usr-001",
        },
      ],
    );
    expect(historial.map((e) => e.tipo)).toEqual(["EMISION", "SEGUIMIENTO", "COBRO"]);
  });
});
