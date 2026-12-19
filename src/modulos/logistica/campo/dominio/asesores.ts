import type { TonoChip } from "@/components/shared";
import type { Unidad } from "@/modulos/catalogos";
import {
  esCobroDeAsesor,
  esperadoPorMetodo,
  estadoDeCuenta,
  totalEsperado,
  type CuentaPorCobrar,
  type EntradaCierre,
  type EntradaCobroMultiforma,
  type EsperadoPorMetodo,
  type Pago,
  type TicketDeCobro,
} from "@/modulos/finanzas";
import {
  totalesDeDocumento,
  type EntradaPedido,
  type PartidaVenta,
  type Pedido,
  type TotalesDocumento,
} from "@/modulos/ventas";
import { sumar, TASA_IVA } from "@/nucleo/dinero";
import {
  ErrorDeNegocio,
  type EntidadDeSucursal,
  type FechaISO,
  type MomentoISO,
} from "@/nucleo/tipos";

import { avanceDeRuta } from "../../dominio/rutas";
import type { ParadaDeRuta } from "../../dominio/tipos";

/*
 * App de asesores (decisiones 10 y 11 del sub-plan 11b, captura p13-1): el
 * pedido, la cobranza y el cierre del día del vendedor en ruta, y la cola de
 * lo capturado sin señal. Las reglas de ventas y de finanzas no se repiten
 * aquí: se arman sus entradas y se resume con sus propias funciones.
 */

/* ------------------------------------------------------------------ pedido */

export interface RenglonDePedido {
  productoId: string;
  descripcion: string;
  unidad: Unidad;
  cantidad: number;
  precioUnitario: number;
}

/** Las partidas de venta de los renglones: sin descuento. */
export function partidasDeRenglones(
  renglones: readonly RenglonDePedido[],
): PartidaVenta[] {
  return renglones.map((r) => ({
    productoId: r.productoId,
    descripcion: r.descripcion,
    cantidad: r.cantidad,
    unidad: r.unidad,
    precioUnitario: r.precioUnitario,
    descuento: 0,
  }));
}

/** Lo que el asesor firma en la app va en las notas del pedido (diseño propio). */
export function notasDeFirma(firmadoPor: string): string {
  return `Firmado por ${firmadoPor.trim()} · app de asesores`;
}

/**
 * La entrada de `crearPedido` desde la app: partidas sin descuento, IVA
 * general y la firma en las notas. Solo rechaza la firma vacía; renglones y
 * cantidades los valida ventas al crear el pedido.
 */
export function armarEntradaDePedido(datos: {
  clienteId: string;
  vendedorId: string;
  fecha: FechaISO;
  renglones: readonly RenglonDePedido[];
  firmadoPor: string;
}): EntradaPedido {
  if (!datos.firmadoPor.trim()) {
    throw new ErrorDeNegocio("Escribe el nombre de quien firma el pedido.");
  }
  return {
    clienteId: datos.clienteId,
    vendedorId: datos.vendedorId,
    fecha: datos.fecha,
    partidas: partidasDeRenglones(datos.renglones),
    tasaIva: TASA_IVA,
    notas: notasDeFirma(datos.firmadoPor),
  };
}

/** Totales del pedido con IVA, con la regla de ventas. */
export function totalDePedido(renglones: readonly RenglonDePedido[]): TotalesDocumento {
  return totalesDeDocumento(partidasDeRenglones(renglones), TASA_IVA);
}

/* ------------------------------------------------------------------ cobranza */

export type EstadoDeCobranza = "VENCIDA" | "POR_VENCER";

export const ETIQUETA_ESTADO_DE_COBRANZA: Readonly<Record<EstadoDeCobranza, string>> = {
  VENCIDA: "Vencida",
  POR_VENCER: "Por vencer",
};

export const TONO_ESTADO_DE_COBRANZA: Readonly<Record<EstadoDeCobranza, TonoChip>> = {
  VENCIDA: "rojo",
  POR_VENCER: "ambar",
};

/** «Vencida» si finanzas la da por vencida; si no, «Por vencer». */
export function estadoDeCobranza(
  cuenta: Pick<CuentaPorCobrar, "saldo" | "total" | "fechaVencimiento" | "cancelada">,
  hoy: FechaISO,
): { clave: EstadoDeCobranza; etiqueta: string; tono: TonoChip } {
  const clave: EstadoDeCobranza =
    estadoDeCuenta(cuenta, hoy) === "VENCIDA" ? "VENCIDA" : "POR_VENCER";
  return {
    clave,
    etiqueta: ETIQUETA_ESTADO_DE_COBRANZA[clave],
    tono: TONO_ESTADO_DE_COBRANZA[clave],
  };
}

/* ------------------------------------------------------------------ cierre */

export interface ResumenDelCierre {
  pedidos: number;
  totalPedidos: number;
  cobros: number;
  esperado: EsperadoPorMetodo;
  totalCobrado: number;
  /** Lo cobrado en efectivo: lo que el asesor debe entregar. */
  efectivoSugerido: number;
  folios: string[];
  visitasHechas: number;
  visitasPlaneadas: number;
}

/**
 * El cierre del día del asesor: sus pedidos de hoy y su total; sus cobros y
 * el efectivo sugerido, con la misma cuenta que usa `cerrarDia`; los folios
 * de sus tickets, y sus visitas hechas de las planeadas.
 */
export function resumenDelCierre(datos: {
  usuarioId: string;
  hoy: FechaISO;
  pedidos: readonly Pick<Pedido, "vendedorId" | "fecha" | "estado" | "total">[];
  pagos: readonly Pick<Pago, "tipo" | "registradoPor" | "fecha" | "metodo" | "monto">[];
  tickets: readonly Pick<TicketDeCobro, "cobradoPor" | "fecha" | "folio">[];
  paradas: readonly ParadaDeRuta[];
}): ResumenDelCierre {
  const { usuarioId, hoy } = datos;
  const pedidos = datos.pedidos.filter(
    (p) => p.vendedorId === usuarioId && p.fecha === hoy && p.estado !== "CANCELADO",
  );
  const esperado = esperadoPorMetodo(datos.pagos, usuarioId, hoy);
  const visitas = avanceDeRuta({ tipo: "VISITAS", paradas: [...datos.paradas] });
  return {
    pedidos: pedidos.length,
    totalPedidos: sumar(pedidos.map((p) => p.total)),
    cobros: datos.pagos.filter(
      (p) => esCobroDeAsesor(p) && p.registradoPor === usuarioId && p.fecha === hoy,
    ).length,
    esperado,
    totalCobrado: totalEsperado(esperado),
    efectivoSugerido: esperado.EFECTIVO,
    folios: datos.tickets
      .filter((t) => t.cobradoPor === usuarioId && t.fecha === hoy)
      .map((t) => t.folio),
    visitasHechas: visitas.hechas,
    visitasPlaneadas: visitas.total,
  };
}

/* ------------------------------------------------------------------ cola sin señal */

/** Lo que la app guarda sin señal: la entrada literal del servicio que la corre. */
export type AccionDeCampo =
  | { tipo: "PEDIDO"; entrada: EntradaPedido }
  | { tipo: "COBRO"; entrada: EntradaCobroMultiforma }
  | { tipo: "CIERRE"; entrada: EntradaCierre }
  | { tipo: "VISITA"; rutaId: string; paradaId: string };

export type TipoDeAccionDeCampo = AccionDeCampo["tipo"];

export type EstadoDeAccionEnCola = "PENDIENTE" | "SINCRONIZADA" | "FALLIDA";

export interface AccionEnCola extends EntidadDeSucursal {
  usuarioId: string;
  accion: AccionDeCampo;
  estado: EstadoDeAccionEnCola;
  resultado?: string;
  error?: string;
  sincronizadoEn?: MomentoISO;
}

export const ETIQUETA_TIPO_DE_ACCION: Readonly<Record<TipoDeAccionDeCampo, string>> = {
  PEDIDO: "Pedido",
  COBRO: "Cobro",
  CIERRE: "Cierre del día",
  VISITA: "Visita",
};

export const ETIQUETA_ESTADO_DE_ACCION: Readonly<Record<EstadoDeAccionEnCola, string>> = {
  PENDIENTE: "Se sincroniza al tener señal",
  SINCRONIZADA: "Sincronizada",
  FALLIDA: "Falló",
};

export const TONO_ESTADO_DE_ACCION: Readonly<Record<EstadoDeAccionEnCola, TonoChip>> = {
  PENDIENTE: "ambar",
  SINCRONIZADA: "verde",
  FALLIDA: "rojo",
};

export interface ResumenDeCola {
  pendientes: number;
  sincronizadas: number;
  fallidas: number;
}

export function resumenDeCola(
  cola: readonly Pick<AccionEnCola, "estado">[],
): ResumenDeCola {
  return {
    pendientes: cola.filter((a) => a.estado === "PENDIENTE").length,
    sincronizadas: cola.filter((a) => a.estado === "SINCRONIZADA").length,
    fallidas: cola.filter((a) => a.estado === "FALLIDA").length,
  };
}
