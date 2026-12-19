import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatCantidad, formatMoneda } from "@/nucleo/formato";

import { ETIQUETA_TIPO_DE_VENTA } from "../dominio/descuentos";
import type { Promocion } from "../dominio/promociones";
import {
  ETIQUETA_MOVIMIENTO_DE_PUNTOS,
  type MovimientoDePuntos,
  type ReglaDePuntos,
} from "../dominio/puntos";
import {
  semillaMovimientosDePuntos,
  semillaPromociones,
  semillaReglasDePuntos,
} from "./semillas-promociones-y-puntos";

/*
 * Promociones y programa de puntos del sub-plan 13 del catálogo 88. Las
 * promociones y las reglas son globales (sin sucursal, como en FolySoft); los
 * movimientos de puntos son de la sucursal donde ocurrieron, pero el saldo se
 * lee de todas (decisión 23).
 */

export const repoPromociones: Repositorio<Promocion> = crearRepositorio<Promocion>({
  coleccion: "ventas.promociones",
  etiqueta: "Promociones",
  prefijoId: "prom",
  semilla: semillaPromociones,
  describir: (promocion) => `${promocion.nombre} (${promocion.descuento}%)`,
});

export const repoReglasDePuntos: Repositorio<ReglaDePuntos> =
  crearRepositorio<ReglaDePuntos>({
    coleccion: "ventas.reglas-de-puntos",
    etiqueta: "Reglas de puntos",
    prefijoId: "rpt",
    semilla: semillaReglasDePuntos,
    describir: (regla) =>
      `${ETIQUETA_TIPO_DE_VENTA[regla.tipoDeVenta]}: ${formatCantidad(regla.puntosPorBloque, "punto", "puntos")} por cada ${formatMoneda(regla.pesosPorBloque)}`,
  });

export const repoMovimientosDePuntos: Repositorio<MovimientoDePuntos> =
  crearRepositorio<MovimientoDePuntos>({
    coleccion: "ventas.movimientos-de-puntos",
    etiqueta: "Movimientos de puntos",
    prefijoId: "pts",
    porSucursal: true,
    semilla: semillaMovimientosDePuntos,
    describir: (movimiento) =>
      `${ETIQUETA_MOVIMIENTO_DE_PUNTOS[movimiento.tipo]} de ${formatCantidad(movimiento.puntos, "punto", "puntos")} de ${movimiento.clienteId}`,
  });
