import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatMoneda, formatNumero } from "@/nucleo/formato";

import type {
  Caja,
  MovimientoDeCaja,
  PesoDeProducto,
  SesionDeCaja,
  TraspasoEntreSucursales,
  VentaDeMostrador,
} from "../dominio/tipos";
import {
  semillaCajas,
  semillaMovimientosDeCaja,
  semillaPesos,
  semillaSesiones,
} from "./semillas";

/* Cajas, turnos, movimientos y ventas son por sucursal; pesos y traspasos, de la empresa. */

export const repoCajas: Repositorio<Caja> = crearRepositorio<Caja>({
  coleccion: "punto-de-venta.cajas",
  etiqueta: "Cajas",
  prefijoId: "caja",
  porSucursal: true,
  semilla: semillaCajas,
  describir: (caja) => caja.nombre,
});

export const repoSesiones: Repositorio<SesionDeCaja> = crearRepositorio<SesionDeCaja>({
  coleccion: "punto-de-venta.sesiones",
  etiqueta: "Turnos de caja",
  prefijoId: "ses",
  porSucursal: true,
  semilla: semillaSesiones,
  describir: (sesion) =>
    `Turno del ${sesion.fecha} en ${sesion.cajaId} (${sesion.estado === "ABIERTA" ? "abierto" : "cerrado"})`,
});

export const repoMovimientosDeCaja: Repositorio<MovimientoDeCaja> =
  crearRepositorio<MovimientoDeCaja>({
    coleccion: "punto-de-venta.movimientos",
    etiqueta: "Movimientos de caja",
    prefijoId: "mca",
    porSucursal: true,
    semilla: semillaMovimientosDeCaja,
    describir: (movimiento) =>
      `${movimiento.tipo} por ${formatMoneda(movimiento.monto)} (${movimiento.referencia})`,
  });

export const repoVentasDeMostrador: Repositorio<VentaDeMostrador> =
  crearRepositorio<VentaDeMostrador>({
    coleccion: "punto-de-venta.ventas",
    etiqueta: "Ventas de mostrador",
    prefijoId: "vme",
    porSucursal: true,
    semilla: () => [],
    describir: (venta) => `${venta.folio} por ${formatMoneda(venta.total)}`,
  });

export const repoPesos: Repositorio<PesoDeProducto> = crearRepositorio<PesoDeProducto>({
  coleccion: "punto-de-venta.pesos",
  etiqueta: "Pesos de producto",
  prefijoId: "pes",
  semilla: semillaPesos,
  describir: (peso) =>
    `${peso.productoId}: ${formatNumero(peso.kgPorPieza)} kg por pieza`,
});

export const repoTraspasos: Repositorio<TraspasoEntreSucursales> =
  crearRepositorio<TraspasoEntreSucursales>({
    coleccion: "punto-de-venta.traspasos",
    etiqueta: "Traspasos entre sucursales",
    prefijoId: "tsu",
    semilla: () => [],
    describir: (traspaso) =>
      `${traspaso.folio}: ${formatNumero(traspaso.cantidad)} de ${traspaso.productoId}`,
  });
