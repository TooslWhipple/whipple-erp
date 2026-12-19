import { describe, expect, it } from "vitest";

import type { CoberturaDeProducto } from "@/modulos/inventario";

import { unaOrden, unSeguimiento } from "./fixtures-abasto";
import {
  nivelDeRiesgo,
  partidasDeOrdenSugerida,
  planeacionDeProveedores,
  plazoDeEntregaDe,
  proveedorDeProducto,
  riesgoDeProducto,
} from "./mrp";

const HOY = "2026-12-07";

function fila(parcial: Partial<CoberturaDeProducto>): CoberturaDeProducto {
  const existencia = parcial.existencia ?? 100;
  const consumoDiario = parcial.consumoDiario ?? 10;
  const enTransito = parcial.enTransito ?? 0;
  return {
    productoId: "prod-1",
    sucursalId: "suc-001",
    existencia,
    enTransito,
    consumoDiario,
    dias: consumoDiario > 0 ? (existencia + enTransito) / consumoDiario : null,
    nivel: "REPONER",
    sugerida: 0,
    ...parcial,
  };
}

describe("riesgo de un producto", () => {
  it("con plazo 14 y consumo 10: 100 piezas es CRITICO con sugerida 340; 200, 400 y 600 suben de nivel", () => {
    const critico = riesgoDeProducto(fila({ existencia: 100 }), 14, HOY);
    expect(critico).toMatchObject({ dias: 10, nivel: "CRITICO", sugerida: 340 });
    expect(critico?.fechaLimite).toBe(HOY);
    expect(riesgoDeProducto(fila({ existencia: 200 }), 14, HOY)).toMatchObject({
      dias: 20,
      nivel: "EN_RIESGO",
      fechaLimite: "2026-12-13",
    });
    expect(riesgoDeProducto(fila({ existencia: 400 }), 14, HOY)?.nivel).toBe("VIGILAR");
    expect(riesgoDeProducto(fila({ existencia: 600 }), 14, HOY)?.nivel).toBe("CUBIERTO");
    expect(nivelDeRiesgo(13.9, 14)).toBe("CRITICO");
  });

  it("un producto sin consumo no se evalúa", () => {
    expect(riesgoDeProducto(fila({ consumoDiario: 0 }), 14, HOY)).toBeNull();
  });
});

describe("proveedor y plazo", () => {
  const ordenes = [
    unaOrden({ id: "ord-1", proveedorId: "prov-1", fecha: "2026-11-01" }),
    unaOrden({ id: "ord-2", proveedorId: "prov-2", fecha: "2026-11-20" }),
  ];

  it("el proveedor de un producto es el de la orden más reciente que lo trae", () => {
    expect(proveedorDeProducto("prod-1", ordenes)).toBe("prov-2");
    expect(proveedorDeProducto("prod-9", ordenes)).toBeUndefined();
  });

  it("el plazo sin datos es 14 y un seguimiento con comprometida anterior a su orden no cuenta", () => {
    expect(plazoDeEntregaDe("prov-1", ordenes, [])).toBe(14);
    const seguimientos = [
      unSeguimiento({ ordenId: "ord-1", fechaComprometida: "2026-11-11" }),
      unSeguimiento({ ordenId: "ord-2", fechaComprometida: "2026-11-10" }),
    ];
    expect(plazoDeEntregaDe("prov-1", ordenes, seguimientos)).toBe(10);
    expect(plazoDeEntregaDe("prov-2", ordenes, seguimientos)).toBe(14);
  });
});

describe("planeación por proveedor", () => {
  const recibida = (id: string, productoId: string, proveedorId: string) =>
    unaOrden({
      id,
      proveedorId,
      partidas: [{ ...unaOrden().partidas[0], productoId, cantidadRecibida: 10 }],
    });
  const ordenes = [
    recibida("ord-1", "prod-1", "prov-1"),
    recibida("ord-2", "prod-2", "prov-1"),
    recibida("ord-3", "prod-3", "prov-2"),
  ];
  const planeacion = planeacionDeProveedores(
    [
      fila({ productoId: "prod-1", existencia: 600 }),
      fila({ productoId: "prod-2", existencia: 100 }),
      fila({ productoId: "prod-3", existencia: 400 }),
      fila({ productoId: "prod-4", existencia: 100 }),
      fila({ productoId: "prod-5", consumoDiario: 0 }),
    ],
    ordenes,
    [],
    HOY,
  );

  it("el proveedor toma el nivel de su peor producto; sin orden previa se cuenta aparte", () => {
    expect(planeacion.tarjetas.map((t) => [t.proveedorId, t.nivel])).toEqual([
      ["prov-1", "CRITICO"],
      ["prov-2", "VIGILAR"],
    ]);
    expect(planeacion.tarjetas[0]).toMatchObject({ criticos: 1, coberturaPromedio: 35 });
    expect(planeacion.sinProveedor).toBe(1);
  });

  it("la orden sugerida solo trae críticos y en riesgo con cantidades enteras", () => {
    const partidas = partidasDeOrdenSugerida(
      planeacion.tarjetas[0],
      new Map([
        ["prod-1", 50],
        ["prod-2", 80],
      ]),
    );
    expect(partidas).toEqual([
      { productoId: "prod-2", cantidad: 340, costoUnitario: 80 },
    ]);
  });
});
