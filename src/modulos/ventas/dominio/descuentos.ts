import type { TonoChip } from "@/components/shared";
import type { Cliente } from "@/modulos/catalogos";
// Reglas y tipos sin el servicio: `demo.ts`, que carga el aporte, llega hasta
// aquí, y el servicio de autorizaciones lee el registro de módulos (C1.10).
import { autorizacionVigente } from "@/nucleo/autorizaciones/reglas";
import type { Autorizacion } from "@/nucleo/autorizaciones/tipos";
import { redondearCentavos } from "@/nucleo/dinero";
import { formatCantidad } from "@/nucleo/formato";
import type { EntidadDeSucursal, MomentoISO } from "@/nucleo/tipos";

import { totalesDeDocumento } from "./documentos";
import type { PartidaVenta, Pedido } from "./tipos";

/*
 * Solicitudes de descuento especial sobre un pedido abierto (sub-plan 13 del
 * catálogo 88, decisiones 9 a 11), con las reglas de FolySoft adaptadas: un
 * motivo, una sola solicitud activa por pedido, porcentaje por partida con
 * tope y un nivel de aprobación. El estado se lee de la autorización.
 */

export type MotivoDeDescuento =
  "ULTIMA_PIEZA" | "PIEZA_DANADA" | "VENTA_DE_CIERRE" | "OTRO";
export type TipoDeVenta = "CONTADO" | "CREDITO";
export type EstadoDeDescuento = "PENDIENTE" | "ACEPTADA" | "RECHAZADA" | "INVALIDADA";

/** Tope del porcentaje que se pide por partida. */
export const TOPE_DESCUENTO_ESPECIAL = 40;
export const TIPO_AUTORIZACION_DESCUENTO = "ventas.descuento-especial";
export const PASO_DESCUENTO = {
  permiso: "ventas.descuentos.autorizar",
  etiqueta: "Gerente comercial",
} as const;
export const PREFIJO_FOLIO_DESCUENTO = "SDD";

/** Los motivos de FolySoft, en su orden; «Otro» exige nota. */
export const MOTIVOS_DE_DESCUENTO: readonly {
  valor: MotivoDeDescuento;
  etiqueta: string;
}[] = [
  { valor: "ULTIMA_PIEZA", etiqueta: "Última pieza" },
  { valor: "PIEZA_DANADA", etiqueta: "Pieza dañada o con desperfecto" },
  { valor: "VENTA_DE_CIERRE", etiqueta: "Venta de cierre" },
  { valor: "OTRO", etiqueta: "Otro" },
];

export const ETIQUETA_TIPO_DE_VENTA: Readonly<Record<TipoDeVenta, string>> = {
  CONTADO: "Contado",
  CREDITO: "Crédito",
};

export const TONO_TIPO_DE_VENTA: Readonly<Record<TipoDeVenta, TonoChip>> = {
  CONTADO: "azul",
  CREDITO: "ambar",
};

export const ETIQUETA_ESTADO_DE_DESCUENTO: Readonly<Record<EstadoDeDescuento, string>> = {
  PENDIENTE: "Pendiente",
  ACEPTADA: "Aceptada",
  RECHAZADA: "Rechazada",
  INVALIDADA: "Invalidada",
};

export const TONO_ESTADO_DE_DESCUENTO: Readonly<Record<EstadoDeDescuento, TonoChip>> = {
  PENDIENTE: "ambar",
  ACEPTADA: "verde",
  RECHAZADA: "rojo",
  INVALIDADA: "neutro",
};

/** Una partida del pedido (por su índice), cuántas piezas y qué porcentaje. */
export interface PartidaDeDescuento {
  indice: number;
  piezas: number;
  porcentaje: number;
}

export interface SolicitudDeDescuento extends EntidadDeSucursal {
  folio: string;
  pedidoId: string;
  clienteId: string;
  tipoDeVenta: TipoDeVenta;
  partidas: PartidaDeDescuento[];
  motivo: MotivoDeDescuento;
  nota?: string;
  monto: number;
  aplicadaEn?: MomentoISO;
  invalidadaEn?: MomentoISO;
  motivoDeInvalidacion?: string;
}

/** Lo que se pide al crear una solicitud. */
export interface EntradaDeDescuento {
  partidas: readonly PartidaDeDescuento[];
  motivo: MotivoDeDescuento;
  nota?: string;
}

export function etiquetaDeMotivo(motivo: MotivoDeDescuento): string {
  return MOTIVOS_DE_DESCUENTO.find((m) => m.valor === motivo)?.etiqueta ?? motivo;
}

/** El motivo con su nota, como lo lee quien autoriza. */
export function textoDeMotivo(motivo: MotivoDeDescuento, nota?: string): string {
  const limpia = nota?.trim();
  return limpia ? `${etiquetaDeMotivo(motivo)}: ${limpia}` : etiquetaDeMotivo(motivo);
}

/** Crédito si el cliente tiene días de crédito; contado si no. Una regla para descuentos, promociones y puntos. */
export function tipoDeVentaDeCliente(cliente: Pick<Cliente, "diasCredito">): TipoDeVenta {
  return cliente.diasCredito > 0 ? "CREDITO" : "CONTADO";
}

export function rutaDeSolicitudDeDescuento(solicitudId: string): string {
  return `/ventas/descuentos?id=${solicitudId}`;
}

/**
 * Las partidas del pedido con el descuento aplicado: cada una suma
 * `porcentaje × piezas / cantidad` puntos a su descuento, sin pasar de 100
 * (decisión 10: 10% sobre 2 de 4 piezas suma 5 puntos).
 */
export function partidasConDescuento(
  pedido: Pick<Pedido, "partidas">,
  partidas: readonly PartidaDeDescuento[],
): Pedido["partidas"] {
  return pedido.partidas.map((partida, indice) => {
    const pedida = partidas.find((p) => p.indice === indice);
    if (!pedida) return { ...partida };
    const extra = (pedida.porcentaje * pedida.piezas) / partida.cantidad;
    return { ...partida, descuento: Math.min(100, partida.descuento + extra) };
  });
}

/** Lo que baja el pedido con la solicitud, antes de IVA: la diferencia de su descuento. */
export function montoDeSolicitud(
  pedido: Pick<Pedido, "partidas">,
  partidas: readonly PartidaDeDescuento[],
): number {
  const antes = totalesDeDocumento(pedido.partidas, 0).descuento;
  const despues = totalesDeDocumento(partidasConDescuento(pedido, partidas), 0).descuento;
  return redondearCentavos(despues - antes);
}

/** La autorización vigente de la solicitud: su origen es la propia solicitud. */
export function autorizacionDeDescuento(
  solicitud: Pick<SolicitudDeDescuento, "id">,
  autorizaciones: readonly Autorizacion[],
): Autorizacion | undefined {
  return autorizacionVigente(TIPO_AUTORIZACION_DESCUENTO, solicitud.id, autorizaciones);
}

/**
 * Estado de la solicitud (decisión 11): invalidada si se retiró; si no, el de
 * su autorización vigente. Una pendiente cuyo pedido ya no está abierto se lee
 * como invalidada sin escribir nada; una aceptada sigue aceptada.
 */
export function estadoDeSolicitudDeDescuento(
  solicitud: SolicitudDeDescuento,
  autorizacion: Autorizacion | undefined,
  pedido: Pick<Pedido, "estado"> | undefined,
): EstadoDeDescuento {
  if (solicitud.invalidadaEn) return "INVALIDADA";
  switch (autorizacion?.estado) {
    case "AUTORIZADA":
      return "ACEPTADA";
    case "RECHAZADA":
      return "RECHAZADA";
    case "CANCELADA":
      return "INVALIDADA";
    default:
      return pedido && pedido.estado !== "ABIERTO" ? "INVALIDADA" : "PENDIENTE";
  }
}

/** Activa: pendiente, o aceptada sin aplicar. Solo puede haber una por pedido. */
export function solicitudActiva(
  solicitud: SolicitudDeDescuento,
  estado: EstadoDeDescuento,
): boolean {
  return estado === "PENDIENTE" || (estado === "ACEPTADA" && !solicitud.aplicadaEn);
}

/** Por qué no sirven las piezas de una partida, o `null`: un entero de 1 a su cantidad. */
export function errorDePiezas(
  piezas: number,
  partida: Pick<PartidaVenta, "cantidad" | "descripcion">,
): string | null {
  return Number.isInteger(piezas) && piezas >= 1 && piezas <= partida.cantidad
    ? null
    : `Las piezas de «${partida.descripcion}» van de 1 a ${partida.cantidad}.`;
}

/** Por qué no sirve el porcentaje de una partida, o `null`: más de 0 y hasta el tope. */
export function errorDePorcentajeEspecial(porcentaje: number): string | null {
  return Number.isFinite(porcentaje) &&
    porcentaje > 0 &&
    porcentaje <= TOPE_DESCUENTO_ESPECIAL
    ? null
    : `El porcentaje va de más de 0 hasta ${TOPE_DESCUENTO_ESPECIAL}%.`;
}

/** «Otro» exige nota. */
export function errorDeNotaDeDescuento(
  motivo: MotivoDeDescuento,
  nota: string | undefined,
): string | null {
  return motivo === "OTRO" && !nota?.trim()
    ? "Con el motivo «Otro», escribe una nota."
    : null;
}

/**
 * Por qué no se puede pedir el descuento, o `null`: pedido abierto, al menos
 * una partida, sin repetir ni inventar partidas, piezas de 1 a la cantidad,
 * porcentaje de más de 0 al tope, nota con «Otro» y ninguna otra activa.
 */
export function errorDeSolicitud(
  pedido: Pick<Pedido, "id" | "estado" | "partidas">,
  entrada: EntradaDeDescuento,
  solicitudes: readonly SolicitudDeDescuento[],
  autorizaciones: readonly Autorizacion[],
): string | null {
  if (pedido.estado !== "ABIERTO") {
    return "Solo se pide un descuento sobre un pedido abierto.";
  }
  if (entrada.partidas.length === 0) {
    return "Elige al menos una partida del pedido.";
  }
  const indices = entrada.partidas.map((p) => p.indice);
  if (new Set(indices).size !== indices.length) {
    return "Una partida aparece dos veces: deja una sola por partida.";
  }
  for (const pedida of entrada.partidas) {
    const partida = pedido.partidas[pedida.indice];
    if (!Number.isInteger(pedida.indice) || !partida) {
      return "Una de las partidas no existe en el pedido.";
    }
    const error =
      errorDePiezas(pedida.piezas, partida) ??
      errorDePorcentajeEspecial(pedida.porcentaje);
    if (error) return error;
  }
  const errorNota = errorDeNotaDeDescuento(entrada.motivo, entrada.nota);
  if (errorNota) return errorNota;
  const activa = solicitudes.find(
    (s) =>
      s.pedidoId === pedido.id &&
      solicitudActiva(
        s,
        estadoDeSolicitudDeDescuento(
          s,
          autorizacionDeDescuento(s, autorizaciones),
          pedido,
        ),
      ),
  );
  if (activa) {
    return `Ya hay una solicitud activa sobre este pedido (${activa.folio}).`;
  }
  return null;
}

/**
 * Lo que se manda a `solicitarAutorizacion` por una solicitud: un paso del
 * gerente, el monto como importe y la propia solicitud como origen. Lo usan
 * el servicio y las autorizaciones de demostración, para que digan lo mismo.
 */
export function solicitudDeAutorizacionDescuento(
  solicitud: Pick<SolicitudDeDescuento, "id" | "folio" | "partidas" | "monto">,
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
  return {
    tipo: TIPO_AUTORIZACION_DESCUENTO,
    titulo: `Descuento especial ${solicitud.folio}`,
    detalle: `${formatCantidad(solicitud.partidas.length, "partida", "partidas")} de un pedido abierto con descuento por pieza.`,
    importe: solicitud.monto,
    motivo,
    origen: {
      id: solicitud.id,
      ruta: rutaDeSolicitudDeDescuento(solicitud.id),
      etiqueta: solicitud.folio,
    },
    pasos: [{ ...PASO_DESCUENTO }],
  };
}

/* ------------------------------------------------------------------ pestañas */

export const ETIQUETA_PESTANA_DESCUENTO: Readonly<Record<EstadoDeDescuento, string>> = {
  PENDIENTE: "Pendientes",
  ACEPTADA: "Aceptadas",
  RECHAZADA: "Rechazadas",
  INVALIDADA: "Invalidadas",
};

const ORDEN_DE_PESTANAS: readonly EstadoDeDescuento[] = [
  "PENDIENTE",
  "ACEPTADA",
  "RECHAZADA",
  "INVALIDADA",
];

export const PESTANAS_DESCUENTO: readonly { id: EstadoDeDescuento; etiqueta: string }[] =
  ORDEN_DE_PESTANAS.map((id) => ({ id, etiqueta: ETIQUETA_PESTANA_DESCUENTO[id] }));

/** Las solicitudes de una pestaña, por el estado ya derivado de cada una. */
export function filtrarSolicitudesDeDescuento(
  solicitudes: readonly SolicitudDeDescuento[],
  estados: ReadonlyMap<string, EstadoDeDescuento>,
  pestana: EstadoDeDescuento,
): SolicitudDeDescuento[] {
  return solicitudes.filter((s) => estados.get(s.id) === pestana);
}
