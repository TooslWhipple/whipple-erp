import { describe, expect, it } from "vitest";

import { semillaCuentasPorPagar } from "@/modulos/finanzas";
import {
  IDS_ORDENES_PARCIALES_SEMBRADAS,
  semillaAlmacenes,
  semillaMovimientos,
} from "@/modulos/inventario";
import { sumar } from "@/nucleo/dinero";

import { ESTADOS_REQUISICION, estadoDeOrden, totalesDeOrden } from "../dominio/compras";
import {
  semillaOrdenesCompra,
  semillaRecepciones,
  semillaRequisiciones,
} from "./semillas";

const HOY = "2026-12-07";

const ordenes = semillaOrdenesCompra(HOY);
const recepciones = semillaRecepciones(HOY);
const requisiciones = semillaRequisiciones(HOY);
const cuentasDeOrden = semillaCuentasPorPagar(HOY).filter(
  (c) => c.origen === "ORDEN_COMPRA",
);
const entradas = semillaMovimientos(HOY).filter((m) => m.origen === "ORDEN_COMPRA");

describe("semilla de compras", () => {
  it("trae 40 órdenes, 18 requisiciones en todos los estados y no pasa de 300 filas", () => {
    expect(cuentasDeOrden).toHaveLength(30);
    expect(ordenes).toHaveLength(40);
    expect(requisiciones).toHaveLength(18);
    expect(new Set(requisiciones.map((r) => r.estado))).toEqual(
      new Set(ESTADOS_REQUISICION),
    );
    expect(recepciones.length).toBeLessThanOrEqual(300);
    expect(new Set(ordenes.map((o) => o.id)).size).toBe(40);
    expect(new Set(ordenes.map((o) => o.folio)).size).toBe(40);
    expect(new Set(requisiciones.map((r) => r.folio)).size).toBe(18);
    expect(ordenes.every((o) => /^OC-\d{4}-\d{4}$/.test(o.folio))).toBe(true);
    expect(ordenes.some((o) => /^ord-\d+$/.test(o.id))).toBe(false);
  });

  it("es determinista y entrega copias", () => {
    const otra = semillaOrdenesCompra(HOY);
    expect(otra).toEqual(ordenes);
    otra[0].partidas[0].cantidad = -1;
    expect(semillaOrdenesCompra(HOY)[0].partidas[0].cantidad).not.toBe(-1);
  });

  it("lo recibido de cada partida es la suma de sus recepciones en las 40 órdenes", () => {
    for (const orden of ordenes) {
      const propias = recepciones.filter((r) => r.ordenId === orden.id);
      for (const partida of orden.partidas) {
        const recibido = sumar(
          propias.flatMap((r) =>
            r.lineas.filter((l) => l.partidaId === partida.id).map((l) => l.cantidad),
          ),
        );
        expect(partida.cantidadRecibida).toBe(recibido);
      }
    }
    for (const ordenId of IDS_ORDENES_PARCIALES_SEMBRADAS) {
      const orden = ordenes.find((o) => o.id === ordenId);
      expect(orden && estadoDeOrden(orden)).toBe("RECIBIDA_PARCIAL");
      expect(recepciones.some((r) => r.ordenId === ordenId)).toBe(true);
    }
  });

  it("una orden por cada cuenta de orden de compra, con sus mismos datos y su factura", () => {
    for (const cuenta of cuentasDeOrden) {
      const propias = ordenes.filter((o) => o.id === cuenta.origenId);
      expect(propias).toHaveLength(1);
      const [orden] = propias;
      expect(orden.proveedorId).toBe(cuenta.proveedorId);
      expect(orden.fecha).toBe(cuenta.fechaEmision);
      expect(orden.sucursalId).toBe(cuenta.sucursalId);
      expect(orden.proyectoId).toBe(cuenta.proyectoId);
      expect(totalesDeOrden(orden).subtotal).toBe(cuenta.subtotal);
      expect(orden.iva).toBe(cuenta.iva);
      expect(orden.cuentaPorPagarId).toBe(cuenta.id);
      expect(estadoDeOrden(orden)).toBe("RECIBIDA");
    }
  });

  it("las entradas de inventario de cada orden suman lo recibido, en su almacén", () => {
    const almacenes = semillaAlmacenes(HOY);
    for (const orden of ordenes) {
      const propias = entradas.filter((m) => m.origenId === orden.id);
      for (const partida of orden.partidas) {
        const recibido = sumar(
          propias
            .filter((m) => m.productoId === partida.productoId)
            .map((m) => m.cantidad),
        );
        expect(recibido).toBe(partida.cantidadRecibida);
      }
      expect(propias.every((m) => m.almacenId === orden.almacenId)).toBe(true);
      expect(propias.every((m) => m.referencia === orden.folio)).toBe(true);
      const almacen = almacenes.find((a) => a.id === orden.almacenId);
      expect(almacen?.sucursalId).toBe(orden.sucursalId);
    }
  });

  it("las 6 órdenes emitidas salen de las requisiciones ordenadas", () => {
    const emitidas = ordenes.filter((o) => estadoDeOrden(o) === "EMITIDA");
    expect(emitidas).toHaveLength(6);
    for (const orden of emitidas) {
      const requisicion = requisiciones.find((r) => r.id === orden.requisicionId);
      expect(requisicion?.estado).toBe("ORDENADA");
      expect(requisicion?.ordenId).toBe(orden.id);
      expect(requisicion?.sucursalId).toBe(orden.sucursalId);
      expect(orden.partidas).toHaveLength(requisicion?.partidas.length ?? 0);
    }
  });

  it("las requisiciones llevan las transiciones de su estado y fechas coherentes", () => {
    for (const requisicion of requisiciones) {
      expect(requisicion.fechaRequerida >= requisicion.fecha).toBe(true);
      expect(requisicion.fecha <= HOY).toBe(true);
      expect(requisicion.partidas.length).toBeGreaterThan(0);
      const ultima = requisicion.transiciones.at(-1);
      expect(ultima?.estado ?? "BORRADOR").toBe(requisicion.estado);
      if (requisicion.estado === "RECHAZADA") {
        expect(requisicion.motivoRechazo).toBeTruthy();
      }
    }
    const vencidas = requisiciones.filter(
      (r) =>
        (r.estado === "SOLICITADA" || r.estado === "APROBADA") && r.fechaRequerida < HOY,
    );
    expect(vencidas.length).toBeGreaterThan(0);
  });
});
