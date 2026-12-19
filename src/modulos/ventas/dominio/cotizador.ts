import type { Producto } from "@/modulos/catalogos";
// Reglas y tipos sin el servicio: el aporte importa las constantes de este
// archivo, y el servicio de autorizaciones lee el registro de módulos (C1.10).
import type { Autorizacion } from "@/nucleo/autorizaciones/tipos";
import { aPesos, redondearCentavos, sumar } from "@/nucleo/dinero";
import type { EntidadDeSucursal } from "@/nucleo/tipos";

import { importePartida, totalesDeDocumento } from "./documentos";
import type { PartidaVenta, TotalesDocumento } from "./tipos";

/*
 * Cotizador de autocotización del vendedor (sub-plan 13 del catálogo 88,
 * decisiones 3 a 8): precio neto contra lista, margen contra objetivo y piso,
 * tramos de aprobación del descuento y disponibilidad en la sucursal que
 * surte. Funciones puras; los servicios y la pantalla las comparten.
 */

/** Margen objetivo y piso de la captura: «objetivo 30% · piso 25%». */
export const MARGEN_OBJETIVO = 0.3;
export const MARGEN_PISO = 0.25;
/** Hasta este porcentaje de descuento aprueba el Gerente comercial; más, Dirección. */
export const TOPE_DESCUENTO_GERENTE = 5;
/** Límite del deslizador (diseño propio, por validar con Allan). */
export const TOPE_DESCUENTO_COTIZADOR = 20;
/** Paso del deslizador: el descuento pedido es múltiplo de medio punto. */
export const INCREMENTO_DESCUENTO_COTIZADOR = 0.5;
export const VALIDEZ_COTIZACION_DIAS = 15;
/** El recuadro «objetivo 4 h» de la captura. */
export const OBJETIVO_DE_RESPUESTA_HORAS = 4;
/** Pesos por dólar de la captura; cada cotización lo captura a mano. */
export const TIPO_DE_CAMBIO_POR_OMISION = 18.5;
export const TIPO_AUTORIZACION_COTIZADOR = "ventas.descuento-de-cotizacion";
export const PASO_GERENTE_COTIZADOR = {
  permiso: "ventas.cotizador.autorizar",
  etiqueta: "Gerente comercial",
} as const;
export const PASO_DIRECCION_COTIZADOR = {
  permiso: "ventas.cotizador.autorizar-direccion",
  etiqueta: "Dirección comercial",
} as const;

export type NivelDeMargen = "OBJETIVO" | "ENTRE_PISO_Y_OBJETIVO" | "BAJO_PISO";
export type TramoDeDescuento = "SIN_APROBACION" | "GERENTE" | "DIRECCION";

/** Lo que el cotizador necesita de un producto del catálogo. */
export type ProductoDelCotizador = Pick<
  Producto,
  | "id"
  | "clave"
  | "descripcion"
  | "unidad"
  | "precioVenta"
  | "costo"
  | "moneda"
  | "tasaIva"
  | "inventariable"
>;

export interface LineaDelCotizador {
  producto: ProductoDelCotizador;
  cantidad: number;
  /** En pesos; si viene (recotizar), sustituye a `precioVenta` convertido. */
  precioLista?: number;
}

/** La ficha que distingue una cotización hecha en el cotizador. */
export interface FichaDeAutocotizacion extends EntidadDeSucursal {
  cotizacionId: string;
  /** Sucursal que surte. */
  baseId: string;
  tipoCambio: number;
  /** Porcentaje de 0 a `TOPE_DESCUENTO_COTIZADOR`. */
  descuentoSolicitado: number;
  recotizadaDeId?: string;
}

export interface ResumenDelCotizador {
  precioLista: number;
  precioNeto: number;
  /** Fracción. */
  ahorroContraLista: number;
  costo: number;
  margen: number;
  nivelDeMargen: NivelDeMargen;
  tramo: TramoDeDescuento;
  pasos: readonly { permiso: string; etiqueta: string }[];
  totales: TotalesDocumento;
}

/** Tolerancia al comparar fracciones de margen sin el ruido de los flotantes. */
const TOLERANCIA_MARGEN = 1e-9;

/** Precio sugerido de un producto: su costo en pesos con el margen mínimo vigente. */
export function precioDeReferencia(
  producto: Pick<Producto, "costo" | "moneda">,
  tipoCambio: number = TIPO_DE_CAMBIO_POR_OMISION,
): number {
  return redondearCentavos(
    aPesos(producto.costo, producto.moneda, tipoCambio) / (1 - MARGEN_PISO),
  );
}

/** Por qué no sirve el descuento pedido, o `null`: de 0 al tope y múltiplo del paso del deslizador. */
export function errorDeDescuentoDelCotizador(porcentaje: number): string | null {
  if (
    !Number.isFinite(porcentaje) ||
    porcentaje < 0 ||
    porcentaje > TOPE_DESCUENTO_COTIZADOR
  ) {
    return `El descuento va de 0 a ${TOPE_DESCUENTO_COTIZADOR}%.`;
  }
  if (!Number.isInteger(porcentaje / INCREMENTO_DESCUENTO_COTIZADOR)) {
    return `El descuento va en pasos de ${INCREMENTO_DESCUENTO_COTIZADOR} puntos.`;
  }
  return null;
}

/** 0%: sin aprobación; hasta el tope del gerente: un nivel; más: Dirección. */
export function tramoDeDescuento(porcentaje: number): TramoDeDescuento {
  if (porcentaje <= 0) return "SIN_APROBACION";
  return porcentaje <= TOPE_DESCUENTO_GERENTE ? "GERENTE" : "DIRECCION";
}

export function nivelDeMargen(margen: number): NivelDeMargen {
  if (margen >= MARGEN_OBJETIVO - TOLERANCIA_MARGEN) return "OBJETIVO";
  return margen >= MARGEN_PISO - TOLERANCIA_MARGEN
    ? "ENTRE_PISO_Y_OBJETIVO"
    : "BAJO_PISO";
}

/** Los pasos de un tramo: Dirección siempre pasa antes por el gerente. */
function pasosPorRegla(
  tramo: TramoDeDescuento,
  margenBajoElPiso: boolean,
): readonly { permiso: string; etiqueta: string }[] {
  if (tramo === "DIRECCION" || margenBajoElPiso) {
    return [{ ...PASO_GERENTE_COTIZADOR }, { ...PASO_DIRECCION_COTIZADOR }];
  }
  return tramo === "GERENTE" ? [{ ...PASO_GERENTE_COTIZADOR }] : [];
}

/**
 * Quién aprueba: el tramo del descuento y, aunque no haya descuento, un
 * margen bajo el piso exige los dos niveles (decisión 4).
 */
export function pasosDeAprobacion(
  porcentaje: number,
  margen: number,
): readonly { permiso: string; etiqueta: string }[] {
  return pasosPorRegla(
    tramoDeDescuento(porcentaje),
    nivelDeMargen(margen) === "BAJO_PISO",
  );
}

/** Precio de lista de una línea en pesos: el anterior si se recotiza, o el del catálogo. */
export function precioListaDeLinea(linea: LineaDelCotizador, tipoCambio: number): number {
  return (
    linea.precioLista ??
    aPesos(linea.producto.precioVenta, linea.producto.moneda, tipoCambio)
  );
}

/** Las partidas que se guardan en la cotización: precio de lista en pesos y el descuento pedido. */
export function partidasDelCotizador(
  lineas: readonly LineaDelCotizador[],
  porcentaje: number,
  tipoCambio: number,
): PartidaVenta[] {
  return lineas.map((linea) => ({
    productoId: linea.producto.id,
    descripcion: linea.producto.descripcion,
    cantidad: linea.cantidad,
    unidad: linea.producto.unidad,
    precioUnitario: precioListaDeLinea(linea, tipoCambio),
    descuento: porcentaje,
  }));
}

/** Porcentaje con dos decimales, para comparar contra los tramos sin ruido de centavos. */
function aCentesimas(valor: number): number {
  return Math.round(valor * 100) / 100;
}

/**
 * Resumen de unas partidas ya guardadas, con los costos de este momento: la
 * lista es el precio del catálogo en pesos (en una partida sin producto, su
 * precio), el neto es lo que dicen las partidas y el descuento efectivo
 * (`ahorroContraLista × 100`) decide el tramo. Lo usa la exigencia de envío.
 */
export function resumenDePartidas(
  partidas: readonly PartidaVenta[],
  productos: readonly Pick<Producto, "id" | "precioVenta" | "costo" | "moneda">[],
  tipoCambio: number,
  tasaIva: number,
): ResumenDelCotizador {
  const porId = new Map(productos.map((p) => [p.id, p]));
  const lista = sumar(
    partidas.map((partida) => {
      const producto = partida.productoId ? porId.get(partida.productoId) : undefined;
      const unitario = producto
        ? aPesos(producto.precioVenta, producto.moneda, tipoCambio)
        : partida.precioUnitario;
      return redondearCentavos(unitario * partida.cantidad);
    }),
  );
  const neto = sumar(partidas.map(importePartida));
  const costo = sumar(
    partidas.map((partida) => {
      const producto = partida.productoId ? porId.get(partida.productoId) : undefined;
      return producto
        ? redondearCentavos(
            aPesos(producto.costo, producto.moneda, tipoCambio) * partida.cantidad,
          )
        : 0;
    }),
  );
  const ahorroContraLista = lista > 0 ? (lista - neto) / lista : 0;
  const margen = neto > 0 ? (neto - costo) / neto : 0;
  const tramo = tramoDeDescuento(aCentesimas(ahorroContraLista * 100));
  return {
    precioLista: lista,
    precioNeto: neto,
    ahorroContraLista,
    costo,
    margen,
    nivelDeMargen: nivelDeMargen(margen),
    tramo,
    // Sin nada vendido no hay margen que cuidar: solo cuenta el descuento.
    pasos: pasosPorRegla(tramo, neto > 0 && nivelDeMargen(margen) === "BAJO_PISO"),
    totales: totalesDeDocumento(partidas, tasaIva),
  };
}

/** Resumen de lo que se arma en el cotizador: las mismas reglas que la exigencia de envío. */
export function resumenDelCotizador(
  lineas: readonly LineaDelCotizador[],
  porcentaje: number,
  tipoCambio: number,
  tasaIva: number,
): ResumenDelCotizador {
  return resumenDePartidas(
    partidasDelCotizador(lineas, porcentaje, tipoCambio),
    lineas.map((linea) => linea.producto),
    tipoCambio,
    tasaIva,
  );
}

/** El descuento en pesos contra lista: lo que una autorización ampara (su `importe`). */
export function descuentoEnPesos(
  resumen: Pick<ResumenDelCotizador, "precioLista" | "precioNeto">,
): number {
  return Math.max(0, redondearCentavos(resumen.precioLista - resumen.precioNeto));
}

/**
 * ¿La autorización ampara el descuento de hoy? Solo si está autorizada, su
 * importe alcanza el descuento en pesos y trae cada paso que hoy se exige.
 */
export function aprobacionCubre(
  autorizacion: Autorizacion | undefined,
  requeridos: readonly { permiso: string }[],
  descuentoEnPesosActual: number,
): boolean {
  if (autorizacion?.estado !== "AUTORIZADA") return false;
  const permisos = new Set(autorizacion.pasos.map((paso) => paso.permiso));
  return (
    (autorizacion.importe ?? 0) >= redondearCentavos(descuentoEnPesosActual) &&
    autorizacion.pasos.length >= requeridos.length &&
    requeridos.every((paso) => permisos.has(paso.permiso))
  );
}

export interface DisponibilidadDeLinea {
  productoId: string;
  necesita: number;
  enBase: number;
  comprometidos: number;
  disponibles: number;
  alcanza: boolean;
}

/** Disponible = existencia en la base menos lo comprometido, nunca negativo (decisión 7). */
export function disponibilidadDeLinea(
  productoId: string,
  necesita: number,
  enBase: number,
  comprometidos: number,
): DisponibilidadDeLinea {
  const disponibles = Math.max(0, enBase - comprometidos);
  return {
    productoId,
    necesita,
    enBase,
    comprometidos,
    disponibles,
    alcanza: necesita <= 0 || disponibles >= necesita,
  };
}

/** Fracción de líneas que alcanzan; 1 si no hay líneas. */
export function porcentajeDisponible(lineas: readonly DisponibilidadDeLinea[]): number {
  if (lineas.length === 0) return 1;
  return lineas.filter((linea) => linea.alcanza).length / lineas.length;
}
