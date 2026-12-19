import type { TonoChip } from "@/components/shared";
import type { Producto } from "@/modulos/catalogos";
// `inventario` no importa `ventas`: leer su índice no cierra ningún ciclo.
import { familiaDeProducto } from "@/modulos/inventario";
import { diasEntre } from "@/nucleo/fechas";
import { formatCantidad } from "@/nucleo/formato";
import type { Entidad, FechaISO } from "@/nucleo/tipos";

import type { TipoDeVenta } from "./descuentos";

/*
 * Promociones globales con vigencia, tipo de venta, departamentos y
 * sucursales (sub-plan 13 del catálogo 88, decisiones 12 a 14). La mejor
 * promoción es la de mayor descuento: la regla `pickBestPromotion` de
 * FolySoft. El cotizador no las aplica; las cobra el punto de venta.
 */

export const TIPOS_DE_PROMOCION = ["TODOS", "CONTADO", "CREDITO"] as const;
export const ORIGENES_DE_PROMOCION = ["CAMPANA", "BAJA_ROTACION", "LIQUIDACION"] as const;
export type TipoDePromocion = (typeof TIPOS_DE_PROMOCION)[number];
export type OrigenDePromocion = (typeof ORIGENES_DE_PROMOCION)[number];

/** Tope del descuento de una promoción (la captura llega a 50.04). */
export const DESCUENTO_MAXIMO_PROMOCION = 60;
/** Una vigente cuyo fin cae en estos días se muestra «por vencer». */
export const DIAS_AVISO_FIN_PROMOCION = 7;

export interface Promocion extends Entidad {
  nombre: string;
  /** Porcentaje que baja el precio; la captura lo rotula «Margen». */
  descuento: number;
  tipo: TipoDePromocion;
  origen: OrigenDePromocion;
  inicio: FechaISO;
  /** Sin fin: «Sin fecha fin». */
  fin?: FechaISO;
  /** Vacío: todos los departamentos. */
  departamentos: string[];
  /** Vacío: todas las sucursales. */
  sucursales: string[];
}

export interface PartidaPromocionable {
  productoId?: string;
  departamento: string;
}

export interface ContextoDePromocion {
  fecha: FechaISO;
  sucursalId: string;
  tipoDeVenta: TipoDeVenta;
}

export type EstadoDePromocion = "PROGRAMADA" | "VIGENTE" | "VENCIDA";
export type EstadoVisibleDePromocion = EstadoDePromocion | "POR_VENCER";

export const ETIQUETA_TIPO_DE_PROMOCION: Readonly<Record<TipoDePromocion, string>> = {
  CONTADO: "Contado",
  CREDITO: "Crédito",
  TODOS: "Sin tipo",
};

export const ETIQUETA_ORIGEN_DE_PROMOCION: Readonly<Record<OrigenDePromocion, string>> = {
  CAMPANA: "Campaña",
  BAJA_ROTACION: "Baja rotación",
  LIQUIDACION: "Liquidación",
};

export const ETIQUETA_ESTADO_DE_PROMOCION: Readonly<
  Record<EstadoVisibleDePromocion, string>
> = {
  PROGRAMADA: "Programada",
  VIGENTE: "Vigente",
  POR_VENCER: `Por vencer en ${formatCantidad(DIAS_AVISO_FIN_PROMOCION, "día", "días")}`,
  VENCIDA: "Vencida",
};

export const TONO_ESTADO_DE_PROMOCION: Readonly<
  Record<EstadoVisibleDePromocion, TonoChip>
> = {
  PROGRAMADA: "azul",
  VIGENTE: "verde",
  POR_VENCER: "ambar",
  VENCIDA: "neutro",
};

/** Programada antes de su inicio, vencida después de su fin (el fin incluye su día). */
export function estadoDePromocion(
  promocion: Pick<Promocion, "inicio" | "fin">,
  hoy: FechaISO,
): EstadoDePromocion {
  if (hoy < promocion.inicio) return "PROGRAMADA";
  return promocion.fin !== undefined && hoy > promocion.fin ? "VENCIDA" : "VIGENTE";
}

/** Como `estadoDePromocion`, y «por vencer» si su fin cae en los próximos días de aviso. */
export function estadoVisibleDePromocion(
  promocion: Pick<Promocion, "inicio" | "fin">,
  hoy: FechaISO,
): EstadoVisibleDePromocion {
  const estado = estadoDePromocion(promocion, hoy);
  return estado === "VIGENTE" &&
    promocion.fin !== undefined &&
    diasEntre(hoy, promocion.fin) <= DIAS_AVISO_FIN_PROMOCION
    ? "POR_VENCER"
    : estado;
}

/** ¿Aplica a esa partida en ese contexto? Vigente, sucursal, tipo y departamento incluidos. */
export function aplicaPromocion(
  promocion: Promocion,
  partida: PartidaPromocionable,
  contexto: ContextoDePromocion,
): boolean {
  return (
    estadoDePromocion(promocion, contexto.fecha) === "VIGENTE" &&
    (promocion.sucursales.length === 0 ||
      promocion.sucursales.includes(contexto.sucursalId)) &&
    (promocion.tipo === "TODOS" || promocion.tipo === contexto.tipoDeVenta) &&
    (promocion.departamentos.length === 0 ||
      promocion.departamentos.includes(partida.departamento))
  );
}

/**
 * Las que aplican, de la mejor a la peor: mayor descuento; si empatan, la de
 * inicio más reciente y luego la de menor id.
 */
export function promocionesAplicables(
  partida: PartidaPromocionable,
  promociones: readonly Promocion[],
  contexto: ContextoDePromocion,
): Promocion[] {
  return promociones
    .filter((p) => aplicaPromocion(p, partida, contexto))
    .sort(
      (a, b) =>
        b.descuento - a.descuento ||
        b.inicio.localeCompare(a.inicio) ||
        a.id.localeCompare(b.id),
    );
}

/** La promoción que gana para la partida, o `undefined` si ninguna aplica. */
export function mejorPromocion(
  partida: PartidaPromocionable,
  promociones: readonly Promocion[],
  contexto: ContextoDePromocion,
): Promocion | undefined {
  return promocionesAplicables(partida, promociones, contexto)[0];
}

export function errorDeNombreDePromocion(nombre: string): string | null {
  return nombre.trim() === "" ? "Escribe el nombre de la promoción." : null;
}

/** El descuento va de 0 (promoción de plazos) al tope. */
export function errorDeDescuentoDePromocion(descuento: number): string | null {
  return Number.isFinite(descuento) &&
    descuento >= 0 &&
    descuento <= DESCUENTO_MAXIMO_PROMOCION
    ? null
    : `El descuento va de 0 a ${DESCUENTO_MAXIMO_PROMOCION}%.`;
}

/** El fin, si lo hay, no es anterior al inicio. */
export function errorDeVigenciaDePromocion(
  inicio: FechaISO,
  fin?: FechaISO,
): string | null {
  return fin !== undefined && fin < inicio
    ? "El fin no puede ser anterior al inicio."
    : null;
}

/** Por qué no sirve la promoción, o `null`: nombre, descuento de 0 al tope y fin no anterior al inicio. */
export function errorDePromocion(
  promocion: Pick<Promocion, "nombre" | "descuento" | "inicio" | "fin">,
): string | null {
  return (
    errorDeNombreDePromocion(promocion.nombre) ??
    errorDeDescuentoDePromocion(promocion.descuento) ??
    errorDeVigenciaDePromocion(promocion.inicio, promocion.fin)
  );
}

/** «Todos» si la lista va vacía o trae todo; el nombre si es uno; «3 sucursales» si son varios. */
export function etiquetaDeAlcance(
  lista: readonly string[],
  total: number,
  singular: string,
  varios: string,
): string {
  if (lista.length === 0 || lista.length >= total) return "Todos";
  return lista.length === 1 ? lista[0] : formatCantidad(lista.length, singular, varios);
}

/** El departamento de un producto es su familia de inventario (decisión 13). */
export function departamentoDeProducto(producto: Pick<Producto, "descripcion">): string {
  return familiaDeProducto(producto.descripcion);
}
