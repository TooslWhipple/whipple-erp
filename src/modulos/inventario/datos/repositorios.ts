import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatNumero } from "@/nucleo/formato";

import type {
  Almacen,
  DanoDeMercancia,
  MovimientoDeCascos,
  MovimientoInventario,
  SolicitudDeReposicion,
} from "../dominio/tipos";
import { semillaAlmacenes, semillaMovimientos } from "./semillas";
import { semillaCascos, semillaReposiciones } from "./semillas-abasto";
import { semillaDanos } from "./semillas-danos";

/* Almacenes y movimientos son por sucursal; la de un movimiento es la de su almacén. */

export const repoAlmacenes: Repositorio<Almacen> = crearRepositorio<Almacen>({
  coleccion: "inventario.almacenes",
  etiqueta: "Almacenes",
  prefijoId: "alm",
  porSucursal: true,
  semilla: semillaAlmacenes,
  describir: (almacen) => `${almacen.clave} ${almacen.nombre}`,
});

export const repoMovimientosInventario: Repositorio<MovimientoInventario> =
  crearRepositorio<MovimientoInventario>({
    coleccion: "inventario.movimientos",
    etiqueta: "Movimientos de inventario",
    prefijoId: "minv",
    porSucursal: true,
    semilla: semillaMovimientos,
    describir: (movimiento) =>
      `${movimiento.tipo === "ENTRADA" ? "Entrada" : "Salida"} de ${formatNumero(movimiento.cantidad)} (${movimiento.referencia})`,
  });

/* Abasto (sub-plan 10 del catálogo 88): daños, reposiciones y cascos, por sucursal. */

export const repoDanos: Repositorio<DanoDeMercancia> = crearRepositorio<DanoDeMercancia>({
  coleccion: "inventario.danos",
  etiqueta: "Mercancía dañada",
  prefijoId: "dan",
  porSucursal: true,
  semilla: semillaDanos,
  describir: (dano) =>
    `${dano.folio}: ${formatNumero(dano.cantidad)} de ${dano.productoId} (${dano.estatus})`,
});

export const repoReposiciones: Repositorio<SolicitudDeReposicion> =
  crearRepositorio<SolicitudDeReposicion>({
    coleccion: "inventario.reposiciones",
    etiqueta: "Solicitudes de reposición",
    prefijoId: "rep",
    porSucursal: true,
    semilla: semillaReposiciones,
    describir: (solicitud) =>
      `${solicitud.folio}: ${solicitud.partidas.length} partidas${solicitud.ordenId ? ` (orden ${solicitud.ordenId})` : ""}`,
  });

export const repoCascos: Repositorio<MovimientoDeCascos> =
  crearRepositorio<MovimientoDeCascos>({
    coleccion: "inventario.cascos",
    etiqueta: "Movimientos de cascos",
    prefijoId: "csc",
    porSucursal: true,
    semilla: semillaCascos,
    describir: (movimiento) =>
      `${movimiento.sentido === "SALIDA" ? "Entrega" : "Devolución"} de ${formatNumero(movimiento.cantidad)} cascos a ${movimiento.clienteId}`,
  });
