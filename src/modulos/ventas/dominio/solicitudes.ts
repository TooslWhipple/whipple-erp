import type { TonoChip } from "@/components/shared";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import type { FechaISO, Moneda } from "@/nucleo/tipos";

import type {
  CotizacionSolicitud,
  EntradaLineaSolicitud,
  EstadoSolicitud,
  LineaCotizacionSolicitud,
  SolicitudCotizacion,
} from "./tipos";

/** Margen por omisión al cotizar una solicitud: 25%. */
export const MARGEN_POR_OMISION = 0.25;

/** Resultado de una línea: el precio unitario en la moneda original; lo demás en MXN. */
export interface CalculoLinea {
  costoPropio: number;
  precioUnitario: number;
  subtotal: number;
  iva: number;
  total: number;
  ganancia: number;
}

/**
 * Cálculo de una línea (decisión 13): costo propio = costo + impuestos;
 * precio = costo propio / (1 − margen); subtotal = precio × cantidad; en USD,
 * subtotal, IVA, total y ganancia se convierten a MXN con el tipo de cambio. El
 * envío no entra al precio: solo resta de la ganancia.
 */
export function calcularLinea(
  entrada: Pick<
    LineaCotizacionSolicitud,
    | "cantidad"
    | "costoUnitario"
    | "impuestoImportacion"
    | "impuestoProducto"
    | "costoEnvio"
  >,
  moneda: Moneda,
  tipoCambio: number,
  margen: number,
  tasaIva: number,
): CalculoLinea {
  const factor = moneda === "USD" ? tipoCambio : 1;
  const costoPropio =
    entrada.costoUnitario + entrada.impuestoImportacion + entrada.impuestoProducto;
  const precioUnitario = redondearCentavos(costoPropio / (1 - margen));
  const subtotalOriginal = redondearCentavos(precioUnitario * entrada.cantidad);
  const subtotal = redondearCentavos(subtotalOriginal * factor);
  const iva = redondearCentavos(subtotal * tasaIva);
  const gananciaOriginal =
    (precioUnitario - costoPropio - entrada.costoEnvio) * entrada.cantidad;
  return {
    costoPropio: redondearCentavos(costoPropio),
    precioUnitario,
    subtotal,
    iva,
    total: redondearCentavos(subtotal + iva),
    ganancia: redondearCentavos(gananciaOriginal * factor),
  };
}

export interface TotalesCotizacionSolicitud {
  subtotal: number;
  iva: number;
  total: number;
  ganancia: number;
}

/** Suma de las líneas de una cotización de solicitud, en MXN. */
export function totalesDeCotizacionSolicitud(
  cotizacion: Pick<
    CotizacionSolicitud,
    "lineas" | "moneda" | "tipoCambio" | "margen" | "tasaIva"
  >,
): TotalesCotizacionSolicitud {
  const calculos = cotizacion.lineas.map((linea) =>
    calcularLinea(
      linea,
      cotizacion.moneda,
      cotizacion.tipoCambio,
      cotizacion.margen,
      cotizacion.tasaIva,
    ),
  );
  return {
    subtotal: sumar(calculos.map((c) => c.subtotal)),
    iva: sumar(calculos.map((c) => c.iva)),
    total: sumar(calculos.map((c) => c.total)),
    ganancia: sumar(calculos.map((c) => c.ganancia)),
  };
}

/** Una solicitud venció si su vigencia ya pasó. */
export function solicitudVencida(
  solicitud: Pick<SolicitudCotizacion, "vigencia">,
  hoy: FechaISO,
): boolean {
  return solicitud.vigencia < hoy;
}

/**
 * Estado de una solicitud (decisión 14): cotizada si ya tiene cotización;
 * sin ella, perdida si venció, urgente si alguna partida lo es, y a tiempo.
 */
export function estadoDeSolicitud(
  solicitud: Pick<SolicitudCotizacion, "vigencia" | "partidas">,
  tieneCotizacion: boolean,
  hoy: FechaISO,
): EstadoSolicitud {
  if (tieneCotizacion) {
    return "COTIZADA";
  }
  if (solicitudVencida(solicitud, hoy)) {
    return "PERDIDA";
  }
  return solicitud.partidas.some((partida) => partida.urgente) ? "URGENTE" : "A_TIEMPO";
}

export const ETIQUETA_ESTADO_SOLICITUD: Record<EstadoSolicitud, string> = {
  COTIZADA: "Cotizada",
  PERDIDA: "Vencida",
  URGENTE: "Urgente",
  A_TIEMPO: "A tiempo",
};

export const TONO_ESTADO_SOLICITUD: Record<EstadoSolicitud, TonoChip> = {
  COTIZADA: "verde",
  PERDIDA: "rojo",
  URGENTE: "ambar",
  A_TIEMPO: "azul",
};

/** Modelo comparable: sin espacios a los lados y sin distinguir mayúsculas. */
function claveDeModelo(modelo: string): string {
  return modelo.trim().toLowerCase();
}

/**
 * Última línea cotizada de un modelo (decisión 16): coincidencia exacta tras
 * recortar espacios y sin distinguir mayúsculas; desempata la fecha de la
 * cotización y luego `creadoEn`, ambos descendentes.
 */
export function ultimaLineaDeModelo(
  historial: readonly CotizacionSolicitud[],
  modelo: string,
): LineaCotizacionSolicitud | undefined {
  const buscado = claveDeModelo(modelo);
  if (buscado === "") {
    return undefined;
  }
  const ordenadas = [...historial].sort(
    (a, b) => b.fecha.localeCompare(a.fecha) || b.creadoEn.localeCompare(a.creadoEn),
  );
  for (const cotizacion of ordenadas) {
    const linea = cotizacion.lineas.find((l) => claveDeModelo(l.modelo) === buscado);
    if (linea) {
      return linea;
    }
  }
  return undefined;
}

/** Los campos que llena "Reutilizar" a partir de una línea anterior. */
export function camposReutilizables(
  linea: LineaCotizacionSolicitud,
): Omit<EntradaLineaSolicitud, "modelo"> {
  return {
    marca: linea.marca,
    proveedor: linea.proveedor,
    tiempoEntrega: linea.tiempoEntrega,
    costoUnitario: linea.costoUnitario,
    impuestoImportacion: linea.impuestoImportacion,
    impuestoProducto: linea.impuestoProducto,
    costoEnvio: linea.costoEnvio,
  };
}
