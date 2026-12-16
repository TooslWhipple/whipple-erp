import type { Producto } from "@/modulos/catalogos";
import { sumar } from "@/nucleo/dinero";
import { normalizarBusqueda } from "@/nucleo/formato";
import type { MomentoISO } from "@/nucleo/tipos";

import {
  PESTANAS_DANO,
  estadoDeCargo,
  filtrarDanos,
  tiempoTranscurrido,
  type PestanaDano,
  type TiempoTranscurrido,
} from "../dominio/danos";
import type { DanoDeMercancia, EstadoCargo } from "../dominio/tipos";

/*
 * Cálculos de la pantalla de Mercancía dañada (captura `p10-3`): las filas de
 * la tabla, los contadores de las pestañas, la búsqueda y las tres tarjetas.
 */

/** Nombres que la tabla muestra en lugar de los ids. */
export interface NombresDeDanos {
  productos: ReadonlyMap<string, Pick<Producto, "descripcion" | "precioVenta">>;
  proveedores: ReadonlyMap<string, string>;
  usuarios: ReadonlyMap<string, string>;
  sucursales: ReadonlyMap<string, string>;
}

export interface FilaDano {
  dano: DanoDeMercancia;
  sucursal: string;
  producto: string;
  registradoPor: string;
  proveedor: string | undefined;
  estadoCargo: EstadoCargo;
  tiempo: TiempoTranscurrido;
}

/** Las filas de la tabla, de la más reciente a la más vieja. */
export function filasDeDanos(
  danos: readonly DanoDeMercancia[],
  nombres: NombresDeDanos,
  ahora: MomentoISO,
): FilaDano[] {
  return [...danos]
    .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn))
    .map((dano) => ({
      dano,
      sucursal: nombres.sucursales.get(dano.sucursalId) ?? dano.sucursalId,
      producto: nombres.productos.get(dano.productoId)?.descripcion ?? dano.productoId,
      registradoPor: nombres.usuarios.get(dano.registradoPor) ?? dano.registradoPor,
      proveedor: dano.proveedorId
        ? (nombres.proveedores.get(dano.proveedorId) ?? dano.proveedorId)
        : undefined,
      estadoCargo: estadoDeCargo(dano),
      tiempo: tiempoTranscurrido(dano, ahora),
    }));
}

/** Cuántos daños hay en cada pestaña. */
export function conteoPorPestana(
  danos: readonly DanoDeMercancia[],
): Record<PestanaDano, number> {
  return Object.fromEntries(
    PESTANAS_DANO.map((pestana) => [pestana, filtrarDanos(danos, pestana).length]),
  ) as Record<PestanaDano, number>;
}

/** Filas cuyo folio, producto o proveedor contiene el texto (sin acentos ni mayúsculas). */
export function buscarDanos(filas: readonly FilaDano[], texto: string): FilaDano[] {
  const buscado = normalizarBusqueda(texto);
  if (!buscado) return [...filas];
  return filas.filter((fila) =>
    [fila.dano.folio, fila.producto, fila.proveedor ?? ""].some((campo) =>
      normalizarBusqueda(campo).includes(buscado),
    ),
  );
}

export interface IndicadoresDanos {
  /** Piezas dañadas. */
  articulos: number;
  /** Piezas por costo unitario. */
  costo: number;
  /** Piezas por precio de venta del producto. */
  valor: number;
}

/** Las tres tarjetas, sobre los daños no cancelados. */
export function indicadoresDanos(
  danos: readonly DanoDeMercancia[],
  productos: NombresDeDanos["productos"],
): IndicadoresDanos {
  const vigentes = danos.filter((dano) => dano.estatus !== "CANCELADA");
  return {
    articulos: vigentes.reduce((suma, dano) => suma + dano.cantidad, 0),
    costo: sumar(vigentes.map((dano) => dano.cantidad * dano.costoUnitario)),
    valor: sumar(
      vigentes.map(
        (dano) => dano.cantidad * (productos.get(dano.productoId)?.precioVenta ?? 0),
      ),
    ),
  };
}
