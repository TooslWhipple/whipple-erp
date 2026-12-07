import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatMoneda } from "@/nucleo/formato";

import type {
  Cotizacion,
  CotizacionSolicitud,
  FacturaVenta,
  MetaVendedor,
  Pedido,
  Prospecto,
  SolicitudCotizacion,
  VentaHistorica,
} from "../dominio/tipos";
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

/* Todo lo de ventas es por sucursal, salvo las metas, que son por vendedor y año. */

export const repoProspectos: Repositorio<Prospecto> = crearRepositorio<Prospecto>({
  coleccion: "ventas.prospectos",
  etiqueta: "Prospectos",
  prefijoId: "pros",
  porSucursal: true,
  semilla: semillaProspectos,
  describir: (prospecto) => prospecto.empresa,
});

export const repoCotizaciones: Repositorio<Cotizacion> = crearRepositorio<Cotizacion>({
  coleccion: "ventas.cotizaciones",
  etiqueta: "Cotizaciones",
  prefijoId: "cot",
  porSucursal: true,
  semilla: semillaCotizaciones,
  describir: (cotizacion) => `${cotizacion.folio} por ${formatMoneda(cotizacion.total)}`,
});

export const repoPedidos: Repositorio<Pedido> = crearRepositorio<Pedido>({
  coleccion: "ventas.pedidos",
  etiqueta: "Pedidos",
  prefijoId: "ped",
  porSucursal: true,
  semilla: semillaPedidos,
  describir: (pedido) => `${pedido.folio} por ${formatMoneda(pedido.total)}`,
});

export const repoFacturasVenta: Repositorio<FacturaVenta> =
  crearRepositorio<FacturaVenta>({
    coleccion: "ventas.facturas",
    etiqueta: "Facturas de venta",
    prefijoId: "fac",
    porSucursal: true,
    semilla: semillaFacturasVenta,
    describir: (factura) => `${factura.folio} por ${formatMoneda(factura.total)}`,
  });

export const repoMetas: Repositorio<MetaVendedor> = crearRepositorio<MetaVendedor>({
  coleccion: "ventas.metas",
  etiqueta: "Metas de vendedores",
  prefijoId: "meta",
  semilla: semillaMetas,
  describir: (meta) =>
    `Meta ${meta.anio} de ${meta.vendedorId}: ${formatMoneda(meta.metaMensual)} al mes`,
});

export const repoVentasHistoricas: Repositorio<VentaHistorica> =
  crearRepositorio<VentaHistorica>({
    coleccion: "ventas.ventasHistoricas",
    etiqueta: "Historial de ventas",
    prefijoId: "vh",
    porSucursal: true,
    semilla: semillaVentasHistoricas,
    describir: (fila) => `${fila.mes} ${fila.vendedorId}`,
  });

export const repoSolicitudes: Repositorio<SolicitudCotizacion> =
  crearRepositorio<SolicitudCotizacion>({
    coleccion: "ventas.solicitudes",
    etiqueta: "Solicitudes de cliente",
    prefijoId: "sol",
    porSucursal: true,
    semilla: semillaSolicitudes,
    describir: (solicitud) => solicitud.folio,
  });

export const repoCotizacionesSolicitud: Repositorio<CotizacionSolicitud> =
  crearRepositorio<CotizacionSolicitud>({
    coleccion: "ventas.cotizacionesSolicitud",
    etiqueta: "Cotizaciones de solicitudes",
    prefijoId: "cs",
    porSucursal: true,
    semilla: semillaCotizacionesSolicitud,
    describir: (cotizacion) => `Cotización de la solicitud ${cotizacion.solicitudId}`,
  });
