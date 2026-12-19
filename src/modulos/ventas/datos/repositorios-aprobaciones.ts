import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import type { FichaDeAutocotizacion } from "../dominio/cotizador";
import type { SolicitudDeDescuento } from "../dominio/descuentos";
import { semillaSolicitudesDeDescuento } from "./semillas-aprobaciones";

/*
 * Datos con aprobación del sub-plan 13 del catálogo 88: la ficha que liga una
 * cotización al cotizador (sin semilla: el cotizador nace vacío) y las
 * solicitudes de descuento especial. En archivo propio: no se editan los
 * repositorios de ventas que ya existían.
 */

export const repoAutocotizaciones: Repositorio<FichaDeAutocotizacion> =
  crearRepositorio<FichaDeAutocotizacion>({
    coleccion: "ventas.autocotizaciones",
    etiqueta: "Fichas del cotizador",
    prefijoId: "acot",
    porSucursal: true,
    semilla: () => [],
    describir: (ficha) =>
      `Cotización ${ficha.cotizacionId} con ${ficha.descuentoSolicitado}% de descuento`,
  });

export const repoSolicitudesDeDescuento: Repositorio<SolicitudDeDescuento> =
  crearRepositorio<SolicitudDeDescuento>({
    coleccion: "ventas.solicitudes-de-descuento",
    etiqueta: "Solicitudes de descuento",
    prefijoId: "sdd",
    porSucursal: true,
    semilla: semillaSolicitudesDeDescuento,
    describir: (solicitud) => `${solicitud.folio} del pedido ${solicitud.pedidoId}`,
  });
