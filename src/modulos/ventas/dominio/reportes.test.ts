import { describe, expect, it } from "vitest";

import {
  anioDe,
  clientesPrincipales,
  diasAbierto,
  facturacionYPedidosPorCliente,
  mesDeCorte,
  metaDelEquipo,
  pedidosSinFacturar,
  ritmoContraMeta,
  ticketPromedio,
  variacion,
  ventaMensualContraMeta,
  ventasPorMes,
  ventasPorTrimestre,
  ventasPorVendedor,
  vendedoresDeSucursal,
  type FacturaDeReporte,
  type HistoricaDeReporte,
  type PedidoDeReporte,
} from "./reportes";

const HOY = "2026-12-07";

function factura(cambios: Partial<FacturaDeReporte> = {}): FacturaDeReporte {
  return {
    fecha: "2026-11-15",
    total: 1_000,
    estado: "VIGENTE",
    vendedorId: "usr-010",
    clienteId: "cli-0001",
    ...cambios,
  };
}

function historica(cambios: Partial<HistoricaDeReporte> = {}): HistoricaDeReporte {
  return {
    mes: "2026-07",
    vendedorId: "usr-010",
    clienteId: "cli-0001",
    facturado: 500,
    facturas: 2,
    pedidos: 600,
    ...cambios,
  };
}

function pedido(cambios: Partial<PedidoDeReporte> = {}): PedidoDeReporte {
  return {
    id: "ped-0001",
    folio: "PED-2026-0001",
    fecha: "2026-11-01",
    total: 800,
    estado: "ABIERTO",
    clienteId: "cli-0001",
    vendedorId: "usr-010",
    ...cambios,
  };
}

describe("corte entre historial y facturas", () => {
  it("el corte es el mes siguiente al último del historial", () => {
    expect(
      mesDeCorte([historica({ mes: "2026-07" }), historica({ mes: "2026-08" })]),
    ).toBe("2026-09");
    expect(mesDeCorte([historica({ mes: "2025-12" })])).toBe("2026-01");
    expect(mesDeCorte([])).toBeNull();
  });

  it("con historial vacío todo sale de las facturas", () => {
    const meses = ventasPorMes([factura({ fecha: "2026-03-02" }), factura()], [], 2026);
    expect(meses[2].total).toBe(1_000);
    expect(meses[10].total).toBe(1_000);
  });

  it("una factura y una fila de historial del mismo mes cuentan una sola vez", () => {
    const meses = ventasPorMes(
      [factura({ fecha: "2026-07-20", total: 999 })],
      [historica({ mes: "2026-07", facturado: 500 })],
      2026,
    );
    expect(meses[6]).toEqual({ mes: "2026-07", total: 500 });
  });

  it("devuelve los 12 meses y excluye canceladas", () => {
    const meses = ventasPorMes(
      [factura(), factura({ estado: "CANCELADA", total: 5_000 })],
      [historica()],
      2026,
    );
    expect(meses).toHaveLength(12);
    expect(meses.map((m) => m.mes)[0]).toBe("2026-01");
    expect(meses[10].total).toBe(1_000);
    expect(meses[6].total).toBe(500);
    expect(meses[0].total).toBe(0);
  });
});

describe("ventas por vendedor", () => {
  it("suma historial y facturas, con el número de facturas", () => {
    const filas = ventasPorVendedor(
      [factura(), factura({ vendedorId: "usr-011", total: 300 })],
      [historica(), historica({ clienteId: undefined, facturado: 200, facturas: 3 })],
      "2026-01-01",
      "2026-12-31",
    );
    expect(filas[0]).toEqual({ vendedorId: "usr-010", total: 1_700, facturas: 6 });
    expect(filas[1]).toEqual({ vendedorId: "usr-011", total: 300, facturas: 1 });
  });

  it("respeta el periodo", () => {
    const filas = ventasPorVendedor(
      [factura()],
      [historica()],
      "2026-11-01",
      "2026-11-30",
    );
    expect(filas).toEqual([{ vendedorId: "usr-010", total: 1_000, facturas: 1 }]);
  });
});

describe("fórmulas", () => {
  it("ritmoContraMeta da 0 con meta 0 o negativa", () => {
    expect(ritmoContraMeta(1_000, 0)).toBe(0);
    expect(ritmoContraMeta(1_000, -5)).toBe(0);
    expect(ritmoContraMeta(1_120, 1_000)).toBeCloseTo(0.12);
  });

  it("variación cero sin previo y ticket cero sin facturas", () => {
    expect(variacion(100, 0)).toBe(0);
    expect(variacion(150, 100)).toBe(0.5);
    expect(ticketPromedio(1_000, 0)).toBe(0);
    expect(ticketPromedio(1_000, 3)).toBe(333.33);
  });
});

describe("clientes", () => {
  it("las filas sin cliente no entran en clientes principales", () => {
    const filas = clientesPrincipales(
      [factura({ clienteId: "cli-0002", total: 50 })],
      [historica({ clienteId: undefined, facturado: 9_999 }), historica()],
      "2026-01-01",
      "2026-12-31",
    );
    expect(filas.map((f) => f.clienteId)).toEqual(["cli-0001", "cli-0002"]);
    expect(filas[0].total).toBe(500);
  });

  it("limita a cinco por omisión", () => {
    const facturas = Array.from({ length: 7 }, (_, i) =>
      factura({ clienteId: `cli-000${i}`, total: 100 + i }),
    );
    expect(clientesPrincipales(facturas, [], "2026-01-01", "2026-12-31")).toHaveLength(5);
  });

  it("las filas sin cliente no entran en facturación por cliente; pedidos sin cancelados", () => {
    const filas = facturacionYPedidosPorCliente(
      [factura(), factura({ fecha: "2026-10-10", total: 500 })],
      [pedido(), pedido({ id: "ped-2", estado: "CANCELADO", total: 7_000 })],
      [historica({ clienteId: undefined, facturado: 9_999, pedidos: 9_999 })],
      "2026-09-01",
      "2026-11-30",
    );
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      clienteId: "cli-0001",
      facturado: 1_500,
      facturas: 2,
      pedidos: 800,
      variacionMensual: 1,
    });
  });
});

describe("meta", () => {
  const usuarios = [
    { id: "usr-009", activo: true, esVendedor: true, sucursalId: "suc-001" },
    { id: "usr-010", activo: true, esVendedor: true, sucursalId: "suc-001" },
    { id: "usr-011", activo: false, esVendedor: true, sucursalId: "suc-001" },
    { id: "usr-012", activo: true, esVendedor: true, sucursalId: "suc-002" },
  ];
  const metas = [
    { vendedorId: "usr-009", anio: 2026, metaMensual: 100 },
    { vendedorId: "usr-010", anio: 2026, metaMensual: 200 },
    { vendedorId: "usr-011", anio: 2026, metaMensual: 400 },
    { vendedorId: "usr-012", anio: 2026, metaMensual: 800 },
    { vendedorId: "usr-010", anio: 2025, metaMensual: 1_600 },
  ];

  it("con sucursal activa excluye a los vendedores de la otra sucursal y a los inactivos", () => {
    expect(metaDelEquipo(metas, usuarios, 2026, "suc-001")).toBe(300);
  });

  it("con Todas suma a todos los activos", () => {
    expect(metaDelEquipo(metas, usuarios, 2026, null)).toBe(1_100);
  });

  it("los vendedores de la sucursal son los activos que venden en ella; con Todas, los de todas", () => {
    const conNoVendedor = [
      ...usuarios,
      { id: "usr-001", activo: true, esVendedor: false, sucursalId: "suc-001" },
    ];
    expect(vendedoresDeSucursal(conNoVendedor, "suc-001").map((u) => u.id)).toEqual([
      "usr-009",
      "usr-010",
    ]);
    expect(vendedoresDeSucursal(conNoVendedor, null).map((u) => u.id)).toEqual([
      "usr-009",
      "usr-010",
      "usr-012",
    ]);
  });

  it("la venta mensual contra meta compara con la meta y con el año anterior", () => {
    const filas = ventaMensualContraMeta(
      [factura(), factura({ fecha: "2025-11-03", total: 500 })],
      [],
      800,
      2026,
    );
    expect(filas).toHaveLength(12);
    expect(filas[10]).toMatchObject({
      actual: 1_000,
      meta: 800,
      anterior: 500,
      variacionAnterior: 1,
    });
    expect(filas[10].variacionMeta).toBeCloseTo(0.25);
  });

  it("las ventas por trimestre agrupan de tres en tres", () => {
    const trimestres = ventasPorTrimestre(
      [factura(), factura({ fecha: "2026-12-01" })],
      [],
      2026,
    );
    expect(trimestres[3]).toMatchObject({
      trimestre: 4,
      actual: 2_000,
      anterior: 0,
      variacion: 0,
    });
  });
});

describe("pedidosSinFacturar", () => {
  it("omite facturados y cancelados, calcula diasAbierto y ordena del más antiguo", () => {
    const filas = pedidosSinFacturar(
      [
        pedido({ id: "p1", fecha: "2026-12-01" }),
        pedido({ id: "p2", fecha: "2026-11-07" }),
        pedido({ id: "p3", estado: "FACTURADO" }),
        pedido({ id: "p4", estado: "CANCELADO" }),
      ],
      HOY,
    );
    expect(filas.map((f) => [f.pedidoId, f.diasAbierto])).toEqual([
      ["p2", 30],
      ["p1", 6],
    ]);
  });

  it("un pedido con fecha futura lleva 0 días abierto, igual en el reporte que en la tabla", () => {
    const futuro = pedido({ id: "p5", fecha: "2026-12-20" });
    expect(diasAbierto(futuro, HOY)).toBe(0);
    expect(pedidosSinFacturar([futuro], HOY)[0].diasAbierto).toBe(0);
  });

  it("solo los abiertos tienen días abiertos", () => {
    expect(diasAbierto(pedido({ fecha: "2026-11-07" }), HOY)).toBe(30);
    expect(diasAbierto(pedido({ estado: "FACTURADO" }), HOY)).toBeNull();
    expect(diasAbierto(pedido({ estado: "CANCELADO" }), HOY)).toBeNull();
  });
});

describe("anioDe", () => {
  it("toma el año de una fecha ISO", () => {
    expect(anioDe("2026-12-07")).toBe(2026);
    expect(anioDe("1999-01-01")).toBe(1999);
  });
});
