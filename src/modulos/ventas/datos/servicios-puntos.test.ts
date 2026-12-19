import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ID_CLIENTE_PUBLICO_EN_GENERAL } from "@/modulos/catalogos";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";

import { totalesDeDocumento } from "../dominio/documentos";
import type { PartidaVenta } from "../dominio/tipos";
import { repoPedidos } from "./repositorios";
import { repoMovimientosDePuntos } from "./repositorios-promociones-y-puntos";
import { cancelarFactura, emitirFactura } from "./servicios";
import {
  acumularPuntos,
  caducarPuntos,
  canjearPuntos,
  guardarReglaDePuntos,
  saldoDePuntos,
} from "./servicios-puntos";

/** Cliente de contado ($50 por punto) sin puntos sembrados. */
const CLIENTE = "cli-0011";
const original = storeConfiguracion.getState().solucionesActivas;

beforeEach(() => {
  prepararDatosDePrueba();
});
afterEach(() => storeConfiguracion.setState({ solucionesActivas: original }));

/** Pedido abierto de la Matriz por $1,000 antes de IVA. */
async function pedidoDeMil(): Promise<string> {
  const partidas: PartidaVenta[] = [
    {
      productoId: "prod-0001",
      descripcion: "Cemento gris",
      cantidad: 10,
      unidad: "PZA",
      precioUnitario: 100,
      descuento: 0,
    },
  ];
  const pedido = await repoPedidos.crear({
    folio: "PED-PRB-0001",
    fecha: "2026-12-07",
    vendedorId: "usr-010",
    clienteId: CLIENTE,
    partidas,
    tasaIva: 0.16,
    ...totalesDeDocumento(partidas, 0.16),
    estado: "ABIERTO",
    sucursalId: "suc-001",
  });
  return pedido.id;
}

async function puntosDelCliente(): Promise<number> {
  return saldoDePuntos(CLIENTE);
}

describe("acumular al facturar", () => {
  it("una factura de $1,000 con $50 por punto deja 20 puntos; cancelar y reemitir no suma otra vez", async () => {
    const pedidoId = await pedidoDeMil();
    const { factura } = await emitirFactura(pedidoId);
    expect(await puntosDelCliente()).toBe(20);

    await cancelarFactura(factura.id);
    await emitirFactura(pedidoId);
    expect(await puntosDelCliente()).toBe(20);
    const acumulaciones = (await repoMovimientosDePuntos.listarTodas()).filter(
      (m) => m.clave === `pedido:${pedidoId}`,
    );
    expect(acumulaciones).toHaveLength(1);
  });

  it("acumular otra vez con la misma clave no duplica y «Público en general» no acumula", async () => {
    const entrada = {
      clienteId: CLIENTE,
      monto: 1_000,
      tipoDeVenta: "CONTADO" as const,
      referencia: "Venta",
      clave: "pedido:prueba",
    };
    expect(await acumularPuntos(entrada)).toBeDefined();
    expect(await acumularPuntos(entrada)).toBeUndefined();
    expect(
      await acumularPuntos({
        ...entrada,
        clienteId: ID_CLIENTE_PUBLICO_EN_GENERAL,
        clave: "pedido:publico",
      }),
    ).toBeUndefined();
  });

  it("con la solución apagada emitir no escribe puntos", async () => {
    storeConfiguracion.setState({
      solucionesActivas: original.filter((id) => id !== "programa-de-puntos"),
    });
    await emitirFactura(await pedidoDeMil());
    expect(await puntosDelCliente()).toBe(0);
  });
});

describe("canje y caducidad", () => {
  it("un canje de 5 deja 15 y da su valor en pesos; canjear de más falla", async () => {
    await emitirFactura(await pedidoDeMil());
    expect(
      await canjearPuntos({ clienteId: CLIENTE, puntos: 5, referencia: "Ticket 12" }),
    ).toEqual({ puntos: 5, valorEnPesos: 5 });
    expect(await puntosDelCliente()).toBe(15);
    await expect(
      canjearPuntos({ clienteId: CLIENTE, puntos: 16, referencia: "Ticket 13" }),
    ).rejects.toThrow(/15 puntos vigentes/);
  });

  it("un lote del año anterior no cuenta y caducarPuntos lo registra una sola vez", async () => {
    await repoMovimientosDePuntos.crear({
      clienteId: CLIENTE,
      tipo: "ACUMULAR",
      puntos: 40,
      anioDeLote: 2025,
      fecha: "2025-11-30",
      referencia: "Ventas de 2025",
    });
    expect(await puntosDelCliente()).toBe(0);
    expect(await caducarPuntos()).toBe(1);
    expect(await caducarPuntos()).toBe(0);
  });

  it("un lote ganado en Guadalajara se canjea desde la Matriz y la caducidad en dos sucursales escribe un solo CADUCAR", async () => {
    await conContextoDatos({ sucursalActivaId: "suc-002" }, () =>
      acumularPuntos({
        clienteId: CLIENTE,
        monto: 500,
        tipoDeVenta: "CONTADO",
        referencia: "Venta en Guadalajara",
        clave: "pedido:gdl",
      }),
    );
    await canjearPuntos({
      clienteId: CLIENTE,
      puntos: 4,
      referencia: "Mostrador Matriz",
    });
    expect(await puntosDelCliente()).toBe(6);

    await repoMovimientosDePuntos.crear({
      clienteId: CLIENTE,
      tipo: "ACUMULAR",
      puntos: 7,
      anioDeLote: 2025,
      fecha: "2025-10-10",
      referencia: "Ventas de 2025",
      sucursalId: "suc-002",
    });
    const escritos = [
      await conContextoDatos({ sucursalActivaId: "suc-001" }, caducarPuntos),
      await conContextoDatos({ sucursalActivaId: "suc-002" }, caducarPuntos),
    ];
    expect(escritos).toEqual([1, 0]);
  });
});

describe("equivalencias", () => {
  it("guardar exige enteros positivos y cambia la acumulación", async () => {
    await expect(
      guardarReglaDePuntos("CONTADO", {
        pesosPorBloque: 0,
        puntosPorBloque: 1,
        valorDelPunto: 1,
      }),
    ).rejects.toThrow(/pesos/);
    await guardarReglaDePuntos("CONTADO", {
      pesosPorBloque: 40,
      puntosPorBloque: 1,
      valorDelPunto: 1,
    });
    await emitirFactura(await pedidoDeMil());
    expect(await puntosDelCliente()).toBe(25);
  });
});
