import { describe, expect, it } from "vitest";

import { totalesDeDocumento } from "@/modulos/ventas";
import { TASA_IVA } from "@/nucleo/dinero";

import { unAlmacen, unCliente, unProducto, unUsuario } from "./fixtures";
import {
  almacenDeMostrador,
  cotizarVenta,
  descuentoCombinado,
  descuentoPorCanje,
  partidasDeVenta,
  problemasDeExistencia,
  validarCobroDeVenta,
  vendedorDeLaVenta,
} from "./venta";

const PRODUCTOS = [
  unProducto({ id: "a", precioVenta: 100 }),
  unProducto({ id: "b", precioVenta: 250, unidad: "KG" }),
  unProducto({ id: "c", precioVenta: 37.5 }),
  unProducto({ id: "usd", precioVenta: 100, moneda: "USD" }),
];

describe("partidas de la venta", () => {
  it("3 partidas con 10 % de descuento dan el mismo total que totalesDeDocumento", () => {
    const lineas = [
      { productoId: "a", cantidad: 2 },
      { productoId: "b", cantidad: 1.5 },
      { productoId: "c", cantidad: 4 },
    ];
    const partidas = partidasDeVenta(lineas, PRODUCTOS, [10, 10, 10], 17.6);
    expect(partidas.map((p) => p.descuento)).toEqual([10, 10, 10]);
    expect(partidas[1]).toMatchObject({
      unidad: "KG",
      precioUnitario: 250,
      cantidad: 1.5,
    });
    const totales = totalesDeDocumento(partidas, TASA_IVA);
    expect(totales).toEqual({ subtotal: 725, descuento: 72.5, iva: 104.4, total: 756.9 });
  });

  it("un producto en USD de 100 a 17.6 se parte a 1 760 pesos", () => {
    const [partida] = partidasDeVenta(
      [{ productoId: "usd", cantidad: 1 }],
      PRODUCTOS,
      [],
      17.6,
    );
    expect(partida).toMatchObject({ precioUnitario: 1_760, descuento: 0 });
  });

  it("un producto que no está en el catálogo se rechaza", () => {
    expect(() =>
      partidasDeVenta([{ productoId: "x", cantidad: 1 }], PRODUCTOS, [], 1),
    ).toThrow(/No se encontró/);
  });
});

describe("descuento por canje", () => {
  it("50 sobre 1 000 es 5 %; un canje mayor al subtotal se recorta a 100 %", () => {
    expect(descuentoPorCanje(1_000, 50)).toBe(5);
    expect(descuentoPorCanje(1_000, 2_500)).toBe(100);
    expect(descuentoPorCanje(0, 50)).toBe(0);
    expect(descuentoPorCanje(1_000, 0)).toBe(0);
  });

  it("el canje se aplica sobre lo que deja la promoción", () => {
    expect(descuentoCombinado(10, 0)).toBe(10);
    expect(descuentoCombinado(0, 5)).toBe(5);
    expect(descuentoCombinado(10, 50)).toBe(55);
  });
});

describe("cotización de la venta", () => {
  const promocion = {
    id: "pro-1",
    creadoEn: "2026-12-01T09:00:00-06:00",
    actualizadoEn: "2026-12-01T09:00:00-06:00",
    nombre: "Contado",
    descuento: 10,
    tipo: "CONTADO" as const,
    origen: "CAMPANA" as const,
    inicio: "2026-12-01",
    departamentos: [],
    sucursales: [],
  };
  const base = {
    lineas: [{ productoId: "a", cantidad: 10 }],
    productos: PRODUCTOS,
    promociones: [promocion],
    tipoCambio: 17.6,
  };

  it("aplica la promoción de contado y no la de crédito", () => {
    const contado = cotizarVenta({
      ...base,
      contexto: { fecha: "2026-12-07", sucursalId: "suc-001", tipoDeVenta: "CONTADO" },
      valorDelCanje: 0,
    });
    expect(contado.promociones[0]?.id).toBe("pro-1");
    expect(contado.totales).toMatchObject({ subtotal: 1_000, descuento: 100 });
    const credito = cotizarVenta({
      ...base,
      contexto: { fecha: "2026-12-07", sucursalId: "suc-001", tipoDeVenta: "CREDITO" },
      valorDelCanje: 0,
    });
    expect(credito.promociones[0]).toBeUndefined();
    expect(credito.totales.descuento).toBe(0);
  });

  it("el canje de 90 sobre lo que deja la promoción (900) baja otros 90", () => {
    const { porcentajeDeCanje, totales } = cotizarVenta({
      ...base,
      contexto: { fecha: "2026-12-07", sucursalId: "suc-001", tipoDeVenta: "CONTADO" },
      valorDelCanje: 90,
    });
    expect(porcentajeDeCanje).toBe(10);
    expect(totales).toMatchObject({ subtotal: 1_000, descuento: 190 });
  });
});

describe("almacén y vendedor", () => {
  it("el almacén de mostrador es el primer activo sin proyecto de la sucursal", () => {
    const almacenes = [
      unAlmacen({ id: "obra", clave: "ALM-A-OBRA", proyectoId: "proy-1" }),
      unAlmacen({ id: "inactivo", clave: "ALM-B", activo: false }),
      unAlmacen({ id: "general", clave: "ALM-MTY-01" }),
      unAlmacen({ id: "otro", clave: "ALM-MTY-02" }),
      unAlmacen({ id: "gdl", clave: "ALM-GDL-01", sucursalId: "suc-002" }),
    ];
    expect(almacenDeMostrador(almacenes, "suc-001")?.id).toBe("general");
    expect(almacenDeMostrador(almacenes, "suc-002")?.id).toBe("gdl");
    expect(almacenDeMostrador(almacenes, "suc-003")).toBeUndefined();
  });

  it("toma el vendedor del cliente y, sin él, el primer vendedor activo de la sucursal", () => {
    const usuarios = [
      unUsuario({ id: "usr-012", sucursalId: "suc-002" }),
      unUsuario({ id: "usr-011" }),
      unUsuario({ id: "usr-010" }),
      unUsuario({ id: "usr-005", activo: false }),
      unUsuario({ id: "usr-019", esVendedor: false }),
    ];
    expect(
      vendedorDeLaVenta(unCliente({ vendedorId: "usr-012" }), usuarios, "suc-001"),
    ).toBe("usr-012");
    expect(vendedorDeLaVenta(unCliente(), usuarios, "suc-001")).toBe("usr-010");
    expect(vendedorDeLaVenta(unCliente(), usuarios, "suc-003")).toBeUndefined();
  });
});

describe("existencia y cobro", () => {
  it("pedir 10 con 8 en existencia lo marca con lo disponible; igual a la existencia pasa", () => {
    const existencia = new Map([
      ["a", 8],
      ["b", 3],
    ]);
    expect(
      problemasDeExistencia(
        [
          { productoId: "a", cantidad: 6 },
          { productoId: "b", cantidad: 3 },
          { productoId: "a", cantidad: 4 },
          { productoId: "z", cantidad: 1 },
        ],
        existencia,
      ),
    ).toEqual([
      { productoId: "a", pedida: 10, disponible: 8 },
      { productoId: "z", pedida: 1, disponible: 0 },
    ]);
  });

  it("efectivo con lo recibido menor al total se rechaza; exacto pasa con cambio cero", () => {
    expect(
      validarCobroDeVenta(
        { forma: "EFECTIVO", monto: 500, datos: { montoRecibido: 400 } },
        500,
      ),
    ).toMatchObject({ valido: false });
    expect(
      validarCobroDeVenta(
        { forma: "EFECTIVO", monto: 500, datos: { montoRecibido: 500 } },
        500,
      ),
    ).toEqual({ valido: true });
  });

  it("el monto es el total completo, y las demás formas piden su banco de depósito", () => {
    expect(
      validarCobroDeVenta(
        { forma: "EFECTIVO", monto: 400, datos: { montoRecibido: 400 } },
        500,
      ),
    ).toEqual({ valido: false, motivo: "El cobro debe ser por el total de la venta." });
    expect(
      validarCobroDeVenta(
        { forma: "EFECTIVO", monto: 600, datos: { montoRecibido: 600 } },
        500,
      ),
    ).toMatchObject({ valido: false });
    expect(
      validarCobroDeVenta(
        {
          forma: "TARJETA",
          monto: 500,
          datos: { ultimosCuatro: "1234", autorizacion: "A1" },
        },
        500,
      ),
    ).toEqual({ valido: false, motivo: "Elige el banco donde se deposita." });
  });
});
