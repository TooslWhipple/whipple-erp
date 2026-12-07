import { describe, expect, it } from "vitest";

import type { FacturaDeReporte, HistoricaDeReporte } from "../dominio/reportes";
import {
  kpisEquipo,
  ritmoDeVendedor,
  ritmoDelEquipo,
  serieMensualPorVendedor,
  tablaDesempeno,
} from "./agregados";

const HOY = "2026-12-07";

function factura(cambios: Partial<FacturaDeReporte> = {}): FacturaDeReporte {
  return {
    fecha: "2026-12-02",
    total: 1_000,
    estado: "VIGENTE",
    vendedorId: "usr-010",
    clienteId: "cli-0001",
    ...cambios,
  };
}

function historica(cambios: Partial<HistoricaDeReporte> = {}): HistoricaDeReporte {
  return {
    mes: "2026-10",
    vendedorId: "usr-010",
    clienteId: "cli-0001",
    facturado: 3_000,
    facturas: 3,
    pedidos: 3_000,
    ...cambios,
  };
}

const VENDEDORES = [
  {
    id: "usr-009",
    nombre: "Gerente",
    activo: true,
    esVendedor: true,
    sucursalId: "suc-001",
  },
  {
    id: "usr-010",
    nombre: "Andrés",
    activo: true,
    esVendedor: true,
    sucursalId: "suc-001",
  },
  {
    id: "usr-012",
    nombre: "Diego",
    activo: true,
    esVendedor: true,
    sucursalId: "suc-002",
  },
];

const METAS = [
  { vendedorId: "usr-009", anio: 2026, metaMensual: 1_000 },
  { vendedorId: "usr-010", anio: 2026, metaMensual: 2_000 },
  { vendedorId: "usr-012", anio: 2026, metaMensual: 4_000 },
];

describe("ritmoDeVendedor", () => {
  it("da nulo sin meta y la fracción con meta", () => {
    expect(ritmoDeVendedor(1_000, undefined)).toBeNull();
    expect(ritmoDeVendedor(1_000, 0)).toBeNull();
    expect(ritmoDeVendedor(1_500, 1_000)).toBe(0.5);
  });
});

describe("tablaDesempeno", () => {
  it("combina historial agregado y facturas sin duplicar un mes, con facturas y ticket", () => {
    const filas = tablaDesempeno(
      [
        factura({ fecha: "2026-10-15", total: 99_999 }),
        factura({ fecha: "2026-11-20", total: 1_000 }),
        factura({ fecha: "2026-11-25", total: 2_000 }),
      ],
      [historica()],
      METAS,
      VENDEDORES.slice(0, 2),
      { desde: "2026-10-01", hasta: "2026-11-30" },
    );
    const andres = filas.find((f) => f.vendedorId === "usr-010");
    expect(andres).toMatchObject({
      venta: 6_000,
      facturas: 5,
      ticket: 1_200,
      meta: 4_000,
    });
    expect(andres?.ritmo).toBe(0.5);
    const gerente = filas.find((f) => f.vendedorId === "usr-009");
    expect(gerente).toMatchObject({ venta: 0, facturas: 0, ticket: 0 });
  });

  it("un vendedor sin meta tiene ritmo nulo", () => {
    const filas = tablaDesempeno([factura()], [], [], VENDEDORES.slice(1, 2), {
      desde: "2026-12-01",
      hasta: "2026-12-31",
    });
    expect(filas[0].meta).toBeUndefined();
    expect(filas[0].ritmo).toBeNull();
  });
});

describe("equipo", () => {
  it("el ritmo del equipo usa la meta del equipo de la sucursal activa", () => {
    const ritmo = ritmoDelEquipo(
      [factura({ total: 4_500 })],
      [],
      METAS,
      VENDEDORES,
      HOY,
      "suc-001",
    );
    expect(ritmo.meta).toBe(3_000);
    expect(ritmo.ritmo).toBe(0.5);
    const todas = ritmoDelEquipo(
      [factura({ total: 4_500 })],
      [],
      METAS,
      VENDEDORES,
      HOY,
      null,
    );
    expect(todas.meta).toBe(7_000);
  });

  it("con meta 0 el ritmo del equipo es nulo", () => {
    expect(
      ritmoDelEquipo([factura()], [], [], VENDEDORES, HOY, "suc-001").ritmo,
    ).toBeNull();
  });

  it("compara el mes contra el anterior", () => {
    const kpis = kpisEquipo(
      [
        factura({ total: 3_000 }),
        factura({ fecha: "2026-11-10", total: 1_000 }),
        factura({ fecha: "2026-11-11", total: 1_000, clienteId: "cli-0002" }),
      ],
      [],
      HOY,
    );
    expect(kpis.ventas).toMatchObject({ actual: 3_000, anterior: 2_000, variacion: 0.5 });
    expect(kpis.clientesAtendidos).toMatchObject({ actual: 1, anterior: 2 });
    expect(kpis.ticketPromedio).toMatchObject({ actual: 3_000, anterior: 1_000 });
  });

  it("arma una fila por mes con una columna por vendedor", () => {
    const serie = serieMensualPorVendedor(
      [factura(), factura({ vendedorId: "usr-009", total: 500 })],
      [],
      VENDEDORES.slice(0, 2),
      2026,
    );
    expect(serie).toHaveLength(12);
    expect(serie[11]).toMatchObject({ "usr-009": 500, "usr-010": 1_000 });
  });
});
