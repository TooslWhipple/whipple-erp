import { describe, expect, it } from "vitest";

import { semillaClientes } from "@/modulos/catalogos";
import { semillaCuentasPorCobrar } from "@/modulos/finanzas";
import { diasEntre, mesDe, sumarMeses } from "@/nucleo/fechas";
import { IDS_VENDEDORES_DEMO, semillaUsuarios } from "@/nucleo/sesion/semilla";

import { totalesDeDocumento } from "../dominio/documentos";
import { estadoDeSolicitud } from "../dominio/solicitudes";
import {
  semillaCotizaciones,
  semillaCotizacionesSolicitud,
  semillaFacturasVenta,
  semillaMetas,
  semillaPedidos,
  semillaProspectos,
  semillaSolicitudes,
  semillaVentasHistoricas,
} from "./semillas";

const HOY = "2026-12-07";
const ANIO = 2026;

describe("facturas sembradas", () => {
  const cuentas = semillaCuentasPorCobrar(HOY).filter(
    (c) => c.origen === "FACTURA_VENTA",
  );
  const facturas = semillaFacturasVenta(HOY);

  it("hay una por cada cuenta FACTURA_VENTA, con su id, folio, total y sucursal", () => {
    expect(facturas).toHaveLength(cuentas.length);
    for (const cuenta of cuentas) {
      const factura = facturas.find((f) => f.id === cuenta.origenId);
      expect(factura).toBeDefined();
      expect(factura?.folio).toBe(cuenta.folio);
      expect(factura?.total).toBe(cuenta.total);
      expect(factura?.sucursalId).toBe(cuenta.sucursalId);
      expect(factura?.clienteId).toBe(cuenta.clienteId);
      expect(factura?.fecha).toBe(cuenta.fechaEmision);
    }
  });

  it("sus totales salen de sus partidas", () => {
    for (const factura of facturas) {
      expect(totalesDeDocumento(factura.partidas, factura.tasaIva).total).toBe(
        factura.total,
      );
    }
  });

  it("el vendedor de cada factura es de la sucursal de la factura", () => {
    const sucursal = new Map(semillaUsuarios(HOY).map((u) => [u.id, u.sucursalId]));
    for (const factura of facturas) {
      expect(sucursal.get(factura.vendedorId)).toBe(factura.sucursalId);
    }
  });

  it("cada factura tiene su pedido facturado con la misma sucursal", () => {
    const pedidos = semillaPedidos(HOY);
    for (const factura of facturas) {
      const pedido = pedidos.find((p) => p.id === factura.pedidoId);
      expect(pedido?.estado).toBe("FACTURADO");
      expect(pedido?.sucursalId).toBe(factura.sucursalId);
      expect(pedido?.facturaId).toBe(factura.id);
    }
  });
});

describe("pedidos y cotizaciones", () => {
  it("hay 20 pedidos abiertos de los últimos 60 días, y ninguno con fecha futura", () => {
    const pedidos = semillaPedidos(HOY);
    const abiertos = pedidos.filter((p) => p.estado === "ABIERTO");
    expect(abiertos).toHaveLength(20);
    expect(abiertos.every((p) => diasEntre(p.fecha, HOY) <= 60)).toBe(true);
    expect(pedidos.every((p) => p.fecha <= HOY)).toBe(true);
    expect(new Set(pedidos.map((p) => p.folio)).size).toBe(pedidos.length);
  });

  it("hay 25 cotizaciones con folio único y alguna aceptada sin pedido", () => {
    const cotizaciones = semillaCotizaciones(HOY);
    const pedidos = semillaPedidos(HOY);
    expect(cotizaciones).toHaveLength(25);
    expect(new Set(cotizaciones.map((c) => c.folio)).size).toBe(25);
    const conPedido = new Set(pedidos.map((p) => p.cotizacionId));
    expect(
      cotizaciones.some((c) => c.estado === "ACEPTADA" && !conPedido.has(c.id)),
    ).toBe(true);
    expect(
      cotizaciones.every((c) => c.clienteId !== undefined || c.prospectoId !== undefined),
    ).toBe(true);
  });

  it("hay 30 prospectos en las seis etapas", () => {
    const prospectos = semillaProspectos(HOY);
    expect(prospectos).toHaveLength(30);
    expect(new Set(prospectos.map((p) => p.etapa)).size).toBe(6);
  });
});

describe("historial y metas", () => {
  const historicas = semillaVentasHistoricas(HOY);
  const facturas = semillaFacturasVenta(HOY);

  it("no pasa de 300 filas y son 24 meses × 4 vendedores × 3", () => {
    expect(historicas.length).toBeLessThanOrEqual(300);
    expect(historicas).toHaveLength(288);
    expect(new Set(historicas.map((h) => h.mes)).size).toBe(24);
  });

  it("ningún mes tiene a la vez facturas sembradas y filas de historial", () => {
    const mesesFacturas = new Set(facturas.map((f) => mesDe(f.fecha)));
    expect(historicas.some((h) => mesesFacturas.has(h.mes))).toBe(false);
  });

  it("el historial termina justo antes del mes de la factura más antigua", () => {
    const corte = facturas.map((f) => mesDe(f.fecha)).sort()[0];
    const ultimo = historicas
      .map((h) => h.mes)
      .sort()
      .at(-1) as string;
    expect(mesDe(sumarMeses(`${ultimo}-01`, 1))).toBe(corte);
  });

  it("las filas con cliente son de clientes del vendedor y llevan su sucursal", () => {
    const clientes = semillaClientes(HOY);
    const sucursal = new Map(semillaUsuarios(HOY).map((u) => [u.id, u.sucursalId]));
    for (const fila of historicas) {
      expect(fila.sucursalId).toBe(sucursal.get(fila.vendedorId));
      if (fila.clienteId) {
        expect(clientes.find((c) => c.id === fila.clienteId)?.vendedorId).toBe(
          fila.vendedorId,
        );
      }
    }
  });

  it("cada vendedor tiene meta del año en curso y del anterior, mayor que 0", () => {
    const metas = semillaMetas(HOY);
    for (const vendedorId of IDS_VENDEDORES_DEMO) {
      for (const anio of [ANIO, ANIO - 1]) {
        const meta = metas.find((m) => m.vendedorId === vendedorId && m.anio === anio);
        expect(meta?.metaMensual).toBeGreaterThan(0);
      }
    }
  });
});

describe("solicitudes", () => {
  const solicitudes = semillaSolicitudes(HOY);
  const cotizaciones = semillaCotizacionesSolicitud(HOY);
  const cotizadas = new Set(cotizaciones.map((c) => c.solicitudId));
  const estados = solicitudes.map((s) => estadoDeSolicitud(s, cotizadas.has(s.id), HOY));

  it("son 20: 4 perdidas, 3 urgentes, 3 a tiempo y 10 cotizadas", () => {
    expect(solicitudes).toHaveLength(20);
    expect(estados.filter((e) => e === "PERDIDA")).toHaveLength(4);
    expect(estados.filter((e) => e === "URGENTE")).toHaveLength(3);
    expect(estados.filter((e) => e === "A_TIEMPO")).toHaveLength(3);
    expect(estados.filter((e) => e === "COTIZADA")).toHaveLength(10);
  });

  it("las urgentes están en la matriz y el historial repite modelos", () => {
    solicitudes.forEach((s, i) => {
      if (estados[i] === "URGENTE") expect(s.sucursalId).toBe("suc-001");
    });
    const modelos = cotizaciones.flatMap((c) => c.lineas.map((l) => l.modelo));
    expect(modelos.length).toBeGreaterThanOrEqual(40);
    expect(new Set(modelos).size).toBeLessThan(modelos.length);
  });

  it("cada cotización es de la sucursal de su solicitud, con una línea por partida", () => {
    for (const cotizacion of cotizaciones) {
      const solicitud = solicitudes.find((s) => s.id === cotizacion.solicitudId);
      expect(cotizacion.sucursalId).toBe(solicitud?.sucursalId);
      expect(cotizacion.lineas).toHaveLength(solicitud?.partidas.length ?? -1);
      expect(cotizacion.fecha <= HOY).toBe(true);
    }
  });
});
