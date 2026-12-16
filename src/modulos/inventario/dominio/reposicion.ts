import type { TonoChip } from "@/components/shared";
import type { Producto } from "@/modulos/catalogos";
// Reglas y tipos sin el servicio: `demo.ts`, que carga el aporte, llega hasta
// aquí, y el servicio de autorizaciones lee el registro de módulos (C1.10).
import { autorizacionVigente } from "@/nucleo/autorizaciones/reglas";
import type { Autorizacion } from "@/nucleo/autorizaciones/tipos";
import { redondearCentavos, sumar } from "@/nucleo/dinero";

import type { CoberturaDeProducto } from "./cobertura";
import type {
  EstadoReposicion,
  PartidaDeReposicion,
  SolicitudDeReposicion,
} from "./tipos";

/*
 * Reposición sugerida con autorización humana (decisión 12): la solicitud
 * nace con su autorización, su estado se lee de ella y solo una autorizada sin
 * orden se puede ordenar.
 */

export const TIPO_AUTORIZACION_REPOSICION = "inventario.orden-sugerida";
export const PREFIJO_FOLIO_REPOSICION = "REP";

/** El único paso de la autorización de una orden sugerida. */
export const PASO_REPOSICION = {
  permiso: "inventario.reposicion.autorizar",
  etiqueta: "Autoriza la orden de compra sugerida",
} as const;

/** Ruta de la solicitud: el origen de su autorización y el enlace desde la bandeja. */
export function rutaDeReposicion(solicitudId: string): string {
  return `/inventario/cobertura?reposicion=${solicitudId}`;
}

export const ETIQUETA_ESTADO_REPOSICION: Readonly<Record<EstadoReposicion, string>> = {
  PENDIENTE: "Pendiente de autorizar",
  AUTORIZADA: "Autorizada",
  RECHAZADA: "Rechazada",
  CANCELADA: "Cancelada",
  ORDENADA: "Ordenada",
};

export const TONO_ESTADO_REPOSICION: Readonly<Record<EstadoReposicion, TonoChip>> = {
  PENDIENTE: "ambar",
  AUTORIZADA: "verde",
  RECHAZADA: "rojo",
  CANCELADA: "neutro",
  ORDENADA: "azul",
};

/**
 * Partidas sugeridas de una sucursal: solo los productos en `REPONER` con algo
 * que pedir, al costo del catálogo, de la menos a la más cubierta.
 */
export function partidasSugeridas(
  filas: readonly CoberturaDeProducto[],
  sucursalId: string,
  productos: readonly Pick<Producto, "id" | "costo">[],
): (PartidaDeReposicion & { dias: number })[] {
  const costo = new Map(productos.map((p) => [p.id, p.costo]));
  return filas
    .filter(
      (fila) =>
        fila.sucursalId === sucursalId &&
        fila.nivel === "REPONER" &&
        fila.sugerida > 0 &&
        costo.has(fila.productoId),
    )
    .sort((a, b) => (a.dias ?? 0) - (b.dias ?? 0))
    .map((fila) => ({
      productoId: fila.productoId,
      cantidad: fila.sugerida,
      costoUnitario: costo.get(fila.productoId) ?? 0,
      dias: fila.dias ?? 0,
    }));
}

/** Importe de las partidas sin IVA: cantidad por costo, al centavo. */
export function importeDeReposicion(partidas: readonly PartidaDeReposicion[]): number {
  return sumar(partidas.map((p) => redondearCentavos(p.cantidad * p.costoUnitario)));
}

/**
 * Por qué no sirven las partidas, o `null`: al menos una, cantidades enteras
 * mayores que cero, costo no negativo y sin producto repetido.
 */
export function errorDePartidas(partidas: readonly PartidaDeReposicion[]): string | null {
  if (partidas.length === 0) {
    return "Agrega al menos un producto a la solicitud.";
  }
  if (partidas.some((p) => !Number.isInteger(p.cantidad) || p.cantidad <= 0)) {
    return "Cada cantidad debe ser un número entero mayor que cero.";
  }
  if (partidas.some((p) => !Number.isFinite(p.costoUnitario) || p.costoUnitario < 0)) {
    return "El costo unitario no puede ser negativo.";
  }
  if (new Set(partidas.map((p) => p.productoId)).size !== partidas.length) {
    return "Un producto aparece dos veces: deja una sola partida por producto.";
  }
  return null;
}

/** La autorización vigente de la solicitud. */
export function autorizacionDeReposicion(
  solicitud: Pick<SolicitudDeReposicion, "id">,
  autorizaciones: readonly Autorizacion[],
): Autorizacion | undefined {
  return autorizacionVigente(TIPO_AUTORIZACION_REPOSICION, solicitud.id, autorizaciones);
}

/**
 * Estado de la solicitud: ordenada si ya tiene orden; si no, el de su
 * autorización vigente (pendiente mientras no haya una registrada).
 */
export function estadoDeReposicion(
  solicitud: SolicitudDeReposicion,
  autorizaciones: readonly Autorizacion[],
): EstadoReposicion {
  if (solicitud.ordenId) {
    return "ORDENADA";
  }
  return autorizacionDeReposicion(solicitud, autorizaciones)?.estado ?? "PENDIENTE";
}

/** Solo una solicitud autorizada y sin orden se puede ordenar. */
export function sePuedeOrdenar(
  solicitud: SolicitudDeReposicion,
  autorizaciones: readonly Autorizacion[],
): boolean {
  return errorParaOrdenar(solicitud, autorizaciones) === null;
}

/** Por qué no se puede ordenar la solicitud, o `null`. */
export function errorParaOrdenar(
  solicitud: SolicitudDeReposicion,
  autorizaciones: readonly Autorizacion[],
): string | null {
  const estado = estadoDeReposicion(solicitud, autorizaciones);
  if (estado === "AUTORIZADA") {
    return null;
  }
  return estado === "ORDENADA"
    ? `La solicitud ${solicitud.folio} ya tiene su orden de compra.`
    : `La solicitud ${solicitud.folio} está ${ETIQUETA_ESTADO_REPOSICION[estado].toLowerCase()}: solo se ordena una autorizada.`;
}

/**
 * Lo que se manda a `solicitarAutorizacion` por una solicitud: un paso con el
 * permiso de autorizar y el importe de sus partidas. Lo usan el servicio y las
 * autorizaciones de demostración, para que digan lo mismo.
 */
export function solicitudDeAutorizacionReposicion(
  solicitud: Pick<SolicitudDeReposicion, "id" | "folio" | "partidas">,
  motivo: string,
): {
  tipo: string;
  titulo: string;
  detalle: string;
  importe: number;
  motivo: string;
  origen: Autorizacion["origen"];
  pasos: { permiso: string; etiqueta: string }[];
} {
  const piezas = solicitud.partidas.length;
  return {
    tipo: TIPO_AUTORIZACION_REPOSICION,
    titulo: `Orden de compra sugerida ${solicitud.folio}`,
    detalle: `${piezas} ${piezas === 1 ? "producto" : "productos"} por reponer, predicción simulada con el consumo de la demo.`,
    importe: importeDeReposicion(solicitud.partidas),
    motivo,
    origen: {
      id: solicitud.id,
      ruta: rutaDeReposicion(solicitud.id),
      etiqueta: solicitud.folio,
    },
    pasos: [{ ...PASO_REPOSICION }],
  };
}
