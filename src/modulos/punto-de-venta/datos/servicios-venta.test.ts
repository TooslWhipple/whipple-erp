import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  ID_CLIENTE_PUBLICO_EN_GENERAL,
  repoClientes,
  repoProductos,
} from "@/modulos/catalogos";
import {
  repoCierresDiarios,
  repoCuentasPorCobrar,
  repoLineasDeCredito,
  repoPagos,
} from "@/modulos/finanzas";
import {
  existenciaDe,
  registrarEntrada,
  repoAlmacenes,
  repoMovimientosInventario,
} from "@/modulos/inventario";
import {
  reglasDePuntos,
  repoAvisos,
  repoFacturasVenta,
  repoPedidos,
  saldoDePuntos,
  tipoDeVentaDeCliente,
  totalesDeDocumento,
  valorDeCanje,
} from "@/modulos/ventas";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { TASA_IVA, sumar } from "@/nucleo/dinero";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";

import { almacenDeMostrador, cotizarVenta, partidasDeVenta } from "../dominio/venta";
import type { SesionDeCaja } from "../dominio/tipos";
import { catalogoDeMostrador } from "./lectura";
import { repoMovimientosDeCaja, repoVentasDeMostrador } from "./repositorios";
import { cortarTurnoSembrado } from "./pruebas";
import { abrirCaja } from "./servicios-caja";
import { registrarVentaDeMostrador, type EntradaDeVenta } from "./servicios-venta";

const CAJERA = "usr-019";
const HOY = "2026-12-07";
const original = storeConfiguracion.getState().solucionesActivas;

/** Sin promociones, para que el total de la prueba sea el de lista. */
function sinSoluciones(...apagadas: IdSolucion[]): void {
  storeConfiguracion.setState({
    solucionesActivas: original.filter((id) => !apagadas.includes(id)),
  });
}

let sesion: SesionDeCaja;

beforeEach(async () => {
  prepararDatosDePrueba({ usuarioId: CAJERA });
  sinSoluciones("promociones");
  await cortarTurnoSembrado(CAJERA);
  sesion = await abrirCaja({
    cajaId: "caja-0001",
    fondoInicial: 1_500,
    tipoCambio: 17.6,
  });
});
afterEach(() => storeConfiguracion.setState({ solucionesActivas: original }));

/** Un artículo en pesos con al menos `minimo` en el almacén de mostrador. */
async function articulo(minimo: number) {
  const encontrado = (await catalogoDeMostrador()).find(
    (a) => a.existencia >= minimo && a.producto.moneda === "MXN",
  );
  if (!encontrado) throw new Error("La semilla no trae existencias en el mostrador.");
  return encontrado;
}

async function totalDe(
  lineas: { productoId: string; cantidad: number }[],
): Promise<number> {
  return totalesDeDocumento(
    partidasDeVenta(lineas, await repoProductos.listarTodas(), [], sesion.tipoCambio),
    TASA_IVA,
  ).total;
}

async function ventaDeContado(
  lineas: { productoId: string; cantidad: number }[],
  cambios: Partial<EntradaDeVenta> = {},
) {
  const total = await totalDe(lineas);
  return registrarVentaDeMostrador({
    sesionId: sesion.id,
    canal: "MOSTRADOR",
    clienteId: ID_CLIENTE_PUBLICO_EN_GENERAL,
    lineas,
    cobro: { forma: "EFECTIVO", monto: total, datos: { montoRecibido: total + 100 } },
    ...cambios,
  });
}

/** Un cliente con días de crédito y sin línea de crédito (no lo frena el semáforo). */
async function clienteConCredito() {
  const lineas = new Set(
    (await repoLineasDeCredito.listarTodas()).map((l) => l.clienteId),
  );
  const cliente = (await repoClientes.listar()).find(
    (c) => c.activo && c.diasCredito > 0 && !lineas.has(c.id),
  );
  if (!cliente) throw new Error("La semilla no trae un cliente con crédito sin línea.");
  return cliente;
}

describe("venta de contado", () => {
  it("2 piezas a «Público en general»: factura vigente, cuenta saldada, ticket, salida VENTA y movimiento de caja", async () => {
    const { producto, existencia } = await articulo(2);
    const avisosAntes = (await repoAvisos.listarTodas()).length;
    const { venta, ticket, motivoSinCobro } = await ventaDeContado([
      { productoId: producto.id, cantidad: 2 },
    ]);
    expect(motivoSinCobro).toBeUndefined();
    expect(venta).toMatchObject({
      folio: "VM-2026-0001",
      estado: "COBRADA",
      canal: "MOSTRADOR",
      cajeroId: CAJERA,
      clienteId: ID_CLIENTE_PUBLICO_EN_GENERAL,
    });
    expect((await repoPedidos.obtener(venta.pedidoId))?.estado).toBe("FACTURADO");
    const factura = await repoFacturasVenta.obtener(venta.facturaId);
    expect(factura?.estado).toBe("VIGENTE");
    expect(factura?.total).toBe(venta.total);
    expect((await repoCuentasPorCobrar.obtener(venta.cuentaId))?.saldo).toBe(0);
    expect(ticket?.monto).toBe(venta.total);
    expect(
      (await repoPagos.listarTodas()).filter((p) => p.id === venta.pagoId),
    ).toHaveLength(1);
    const salidas = (await repoMovimientosInventario.listarTodas()).filter(
      (m) => m.origen === "VENTA",
    );
    expect(salidas).toEqual([
      expect.objectContaining({
        origenId: venta.facturaId,
        cantidad: 2,
        referencia: venta.folio,
      }),
    ]);
    expect(
      existenciaDe(
        await repoMovimientosInventario.listarTodas(),
        producto.id,
        venta.almacenId,
      ).cantidad,
    ).toBe(existencia - 2);
    expect(await repoMovimientosDeCaja.listar()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sesionId: sesion.id,
          tipo: "VENTA",
          forma: "EFECTIVO",
          monto: venta.total,
          ventaId: venta.id,
          pagoId: venta.pagoId,
        }),
      ]),
    );
    // Los avisos de pedido creado y facturado quedan sin destinatario y la venta no falla.
    expect((await repoAvisos.listarTodas()).length - avisosAntes).toBeLessThanOrEqual(2);
  });

  it("un producto en dólares se cobra convertido con la paridad de la caja", async () => {
    const enDolares = (await repoProductos.listarTodas()).find(
      (p) => p.moneda === "USD" && p.inventariable && p.activo,
    );
    if (!enDolares) throw new Error("La semilla no trae productos en dólares.");
    const almacen = almacenDeMostrador(await repoAlmacenes.listar(), sesion.sucursalId);
    if (!almacen) throw new Error("La Matriz no trae almacén general.");
    await registrarEntrada({
      productoId: enDolares.id,
      almacenId: almacen.id,
      cantidad: 3,
      costoUnitario: 1_000,
      origen: "MANUAL",
      referencia: "Entrada de prueba",
    });
    const { venta } = await ventaDeContado([{ productoId: enDolares.id, cantidad: 1 }]);
    const factura = await repoFacturasVenta.obtener(venta.facturaId);
    expect(factura?.partidas[0].precioUnitario).toBe(
      Math.round(enDolares.precioVenta * 17.6 * 100) / 100,
    );
  });

  it("una venta de contado a un cliente acumula puntos una sola vez (los de la factura)", async () => {
    const cliente = await clienteConCredito();
    const { producto } = await articulo(2);
    const antes = await saldoDePuntos(cliente.id);
    const { venta } = await ventaDeContado([{ productoId: producto.id, cantidad: 2 }], {
      clienteId: cliente.id,
    });
    const factura = await repoFacturasVenta.obtener(venta.facturaId);
    const regla = (await reglasDePuntos()).find(
      (r) => r.tipoDeVenta === tipoDeVentaDeCliente(cliente),
    );
    if (!factura || !regla) throw new Error("Sin factura o sin regla de puntos.");
    const esperados =
      Math.floor((factura.subtotal - factura.descuento) / regla.pesosPorBloque) *
      regla.puntosPorBloque;
    expect((await saldoDePuntos(cliente.id)) - antes).toBe(esperados);
  });
});

describe("venta por cobrar y rechazos", () => {
  it("sin cobro a un cliente con crédito queda por cobrar, con la cuenta abierta y sin movimiento de caja", async () => {
    const cliente = await clienteConCredito();
    const { producto } = await articulo(1);
    const { venta, ticket } = await registrarVentaDeMostrador({
      sesionId: sesion.id,
      canal: "MOSTRADOR",
      clienteId: cliente.id,
      lineas: [{ productoId: producto.id, cantidad: 1 }],
    });
    expect(venta.estado).toBe("POR_COBRAR");
    expect(ticket).toBeUndefined();
    expect((await repoCuentasPorCobrar.obtener(venta.cuentaId))?.saldo).toBe(venta.total);
    expect(
      (await repoMovimientosDeCaja.listar()).some((m) => m.ventaId === venta.id),
    ).toBe(false);
  });

  it("dejar por cobrar a un cliente sin días de crédito se rechaza", async () => {
    const { producto } = await articulo(1);
    await expect(
      registrarVentaDeMostrador({
        sesionId: sesion.id,
        canal: "MOSTRADOR",
        clienteId: ID_CLIENTE_PUBLICO_EN_GENERAL,
        lineas: [{ productoId: producto.id, cantidad: 1 }],
      }),
    ).rejects.toThrow("Solo se deja por cobrar a un cliente con días de crédito.");
  });

  it("sin turno abierto, sin existencia o con la tarjeta incompleta se rechaza sin crear pedido ni salida", async () => {
    const { producto, existencia } = await articulo(1);
    const pedidos = (await repoPedidos.listarTodas()).length;
    const movimientos = (await repoMovimientosInventario.listarTodas()).length;
    await expect(
      ventaDeContado([{ productoId: producto.id, cantidad: 1 }], {
        sesionId: "ses-0001",
      }),
    ).rejects.toThrow(/cerrado/);
    await expect(
      ventaDeContado([{ productoId: producto.id, cantidad: existencia + 1 }]),
    ).rejects.toThrow(/Solo hay/);
    const total = await totalDe([{ productoId: producto.id, cantidad: 1 }]);
    await expect(
      ventaDeContado([{ productoId: producto.id, cantidad: 1 }], {
        cobro: {
          forma: "TARJETA",
          monto: total,
          datos: { autorizacion: "A1", cuentaBancariaId: "cb-0001" },
        },
      }),
    ).rejects.toThrow("Escribe los últimos cuatro dígitos de la tarjeta.");
    expect((await repoPedidos.listarTodas()).length).toBe(pedidos);
    expect((await repoMovimientosInventario.listarTodas()).length).toBe(movimientos);
  });

  it("con el crédito rebasado no se crea pedido y el saldo de puntos no cambia", async () => {
    const cliente = await clienteConCredito();
    await repoLineasDeCredito.crear({
      clienteId: cliente.id,
      limite: 1,
      plazoDias: cliente.diasCredito,
      estado: "ACTIVA",
      vigenteDesde: HOY,
    });
    const { producto } = await articulo(1);
    const pedidos = (await repoPedidos.listarTodas()).length;
    const puntos = await saldoDePuntos(cliente.id);
    await expect(
      ventaDeContado([{ productoId: producto.id, cantidad: 1 }], {
        clienteId: cliente.id,
      }),
    ).rejects.toThrow(/línea de crédito/);
    expect((await repoPedidos.listarTodas()).length).toBe(pedidos);
    expect(await saldoDePuntos(cliente.id)).toBe(puntos);
  });

  it("si el cobro se rechaza tras facturar, devuelve la venta por cobrar con el motivo y un solo pedido", async () => {
    await repoCierresDiarios.crear({
      sucursalId: "suc-001",
      asesorId: CAJERA,
      fecha: HOY,
      esperado: { EFECTIVO: 0, TRANSFERENCIA: 0, TARJETA: 0, CHEQUE: 0, OTRO: 0 },
      efectivoEntregado: 0,
      diferencia: 0,
      cerradoPor: CAJERA,
      cerradoEn: `${HOY}T18:00:00-06:00`,
      estado: "CERRADO",
    });
    const { producto } = await articulo(1);
    const pedidos = (await repoPedidos.listarTodas()).length;
    const facturas = (await repoFacturasVenta.listarTodas()).length;
    const resultado = await ventaDeContado([{ productoId: producto.id, cantidad: 1 }]);
    expect(resultado.venta.estado).toBe("POR_COBRAR");
    expect(resultado.motivoSinCobro).toMatch(/ya está cerrado/);
    expect(resultado.ticket).toBeUndefined();
    expect((await repoPedidos.listarTodas()).length).toBe(pedidos + 1);
    expect((await repoFacturasVenta.listarTodas()).length).toBe(facturas + 1);
  });
});

async function clienteConLinea(clienteId: string): Promise<boolean> {
  return (await repoLineasDeCredito.listarTodas()).some((l) => l.clienteId === clienteId);
}

describe("canje de puntos", () => {
  async function clienteConPuntos() {
    for (const cliente of await repoClientes.listar()) {
      if (cliente.id === ID_CLIENTE_PUBLICO_EN_GENERAL) continue;
      const saldo = await saldoDePuntos(cliente.id);
      if (saldo >= 10 && !(await clienteConLinea(cliente.id))) return { cliente, saldo };
    }
    throw new Error("La semilla no trae un cliente con puntos y sin línea de crédito.");
  }

  it("con un canje el total baja y el saldo del cliente también", async () => {
    const { cliente, saldo } = await clienteConPuntos();
    const { producto } = await articulo(2);
    const lineas = [{ productoId: producto.id, cantidad: 2 }];
    const lista = await totalDe(lineas);
    const regla = (await reglasDePuntos()).find(
      (r) => r.tipoDeVenta === tipoDeVentaDeCliente(cliente),
    );
    if (!regla) throw new Error("Sin regla de puntos.");
    const { total } = cotizarVenta({
      lineas,
      productos: await repoProductos.listarTodas(),
      promociones: [],
      contexto: { fecha: HOY, sucursalId: "suc-001", tipoDeVenta: "CONTADO" },
      tipoCambio: 17.6,
      valorDelCanje: valorDeCanje(10, regla),
    }).totales;
    const { venta } = await registrarVentaDeMostrador({
      sesionId: sesion.id,
      canal: "MOSTRADOR",
      clienteId: cliente.id,
      lineas,
      puntosACanjear: 10,
      cobro: { forma: "EFECTIVO", monto: total, datos: { montoRecibido: total } },
    });
    expect(venta.total).toBeLessThan(lista);
    expect(venta.puntosCanjeados).toBe(10);
    expect(await saldoDePuntos(cliente.id)).toBeLessThan(saldo);
  });

  it("un canje mayor al saldo se rechaza sin escribir", async () => {
    const { cliente, saldo } = await clienteConPuntos();
    const { producto } = await articulo(1);
    const pedidos = (await repoPedidos.listarTodas()).length;
    await expect(
      ventaDeContado([{ productoId: producto.id, cantidad: 1 }], {
        clienteId: cliente.id,
        puntosACanjear: saldo + 1,
      }),
    ).rejects.toThrow(/no alcanza/);
    expect((await repoPedidos.listarTodas()).length).toBe(pedidos);
  });
});

describe("cuadre", () => {
  it("pedidos, facturas y cuentas por cobrar de las ventas suman lo vendido", async () => {
    const { producto } = await articulo(3);
    const cliente = await clienteConCredito();
    const primera = await ventaDeContado([{ productoId: producto.id, cantidad: 1 }]);
    const segunda = await registrarVentaDeMostrador({
      sesionId: sesion.id,
      canal: "MOSTRADOR",
      clienteId: cliente.id,
      lineas: [{ productoId: producto.id, cantidad: 2 }],
    });
    const ventas = [primera.venta, segunda.venta];
    const vendido = sumar(ventas.map((v) => v.total));
    const pedidos = await Promise.all(ventas.map((v) => repoPedidos.obtener(v.pedidoId)));
    const facturas = await Promise.all(
      ventas.map((v) => repoFacturasVenta.obtener(v.facturaId)),
    );
    const cuentas = await Promise.all(
      ventas.map((v) => repoCuentasPorCobrar.obtener(v.cuentaId)),
    );
    expect(sumar(pedidos.map((p) => p?.total ?? 0))).toBe(vendido);
    expect(sumar(facturas.map((f) => f?.total ?? 0))).toBe(vendido);
    expect(sumar(cuentas.map((c) => c?.total ?? 0))).toBe(vendido);
    expect((await repoVentasDeMostrador.listar()).map((v) => v.folio)).toEqual([
      "VM-2026-0001",
      "VM-2026-0002",
    ]);
  });
});
