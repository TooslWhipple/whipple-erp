import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatNumero } from "@/nucleo/formato";

import type { Almacen, MovimientoInventario } from "../dominio/tipos";
import { semillaAlmacenes, semillaMovimientos } from "./semillas";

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
