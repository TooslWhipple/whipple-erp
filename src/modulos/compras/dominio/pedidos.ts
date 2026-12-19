import type { TonoChip } from "@/components/shared";
import { diasEntre, sumarDias } from "@/nucleo/fechas";
import { formatFecha } from "@/nucleo/formato";
import { crearPrng, semillaDeTexto } from "@/nucleo/prng";
import {
  ErrorDeNegocio,
  type EntidadDeSucursal,
  type FechaISO,
  type MomentoISO,
} from "@/nucleo/tipos";

import { estadoDeOrden, pendientePorRecibir } from "./compras";
import type { OrdenCompra } from "./tipos";

/*
 * Pedidos y backorder (captura `p05-2`, decisiones 3 a 7 del sub-plan 10b):
 * el seguimiento de una orden de compra abierta vive aparte de la orden,
 * ligado por `ordenId`, con su etapa, su ETA, la fecha que prometió el
 * proveedor y la bitácora de avisos. La orden no cambia de forma (C7).
 */

/** De menor a mayor avance; el orden de las barras de la captura. */
export type EtapaDePedido =
  "CONFIRMADO" | "EN_PREPARACION" | "EN_TRANSITO" | "ADUANA" | "EN_REPARTO" | "ENTREGADO";

/** De dónde llegó el último aviso del pedido (decisión 4). */
export type FuenteDeAviso =
  | "CORREO_PROVEEDOR"
  | "WHATSAPP_PROVEEDOR"
  | "API_PAQUETERIA"
  | "PORTAL_PROVEEDOR"
  | "MANUAL";

/** Una entrada de la bitácora de un pedido. */
export interface EventoDePedido {
  momento: MomentoISO;
  fuente: FuenteDeAviso;
  texto: string;
  etapa?: EtapaDePedido;
  eta?: FechaISO;
  usuarioId?: string;
  /** Solo lo pone `leerAvisosSimulados`; un aviso manual nunca. */
  automatico?: true;
}

export interface SeguimientoDePedido extends EntidadDeSucursal {
  ordenId: string;
  etapa: EtapaDePedido;
  /** Lo que dice la última lectura. */
  eta: FechaISO;
  /** Lo que prometió el proveedor: solo se cambia con motivo (decisión 5). */
  fechaComprometida: FechaISO;
  fuente: FuenteDeAviso;
  transportista?: string;
  bitacora: EventoDePedido[];
}

/** Un seguimiento sin los campos que pone el repositorio: el guardado o el de omisión. */
export type DatosDeSeguimiento = Omit<SeguimientoDePedido, keyof EntidadDeSucursal>;

/** Lo que trae un aviso: mueve la etapa y la ETA, nunca la fecha comprometida. */
export interface AvisoDePedido {
  fuente: FuenteDeAviso;
  texto: string;
  etapa?: EtapaDePedido;
  eta?: FechaISO;
}

export const ETAPAS_DE_PEDIDO: readonly EtapaDePedido[] = [
  "CONFIRMADO",
  "EN_PREPARACION",
  "EN_TRANSITO",
  "ADUANA",
  "EN_REPARTO",
  "ENTREGADO",
];

export const ETIQUETA_ETAPA_PEDIDO: Record<EtapaDePedido, string> = {
  CONFIRMADO: "Confirmado",
  EN_PREPARACION: "En preparación",
  EN_TRANSITO: "En tránsito",
  ADUANA: "Aduana",
  EN_REPARTO: "En reparto",
  ENTREGADO: "Entregado",
};

export const TONO_ETAPA_PEDIDO: Record<EtapaDePedido, TonoChip> = {
  CONFIRMADO: "neutro",
  EN_PREPARACION: "morado",
  EN_TRANSITO: "azul",
  ADUANA: "ambar",
  EN_REPARTO: "azul",
  ENTREGADO: "verde",
};

export const FUENTES_DE_AVISO: readonly FuenteDeAviso[] = [
  "CORREO_PROVEEDOR",
  "WHATSAPP_PROVEEDOR",
  "API_PAQUETERIA",
  "PORTAL_PROVEEDOR",
  "MANUAL",
];

export const ETIQUETA_FUENTE_AVISO: Record<FuenteDeAviso, string> = {
  CORREO_PROVEEDOR: "Correo del proveedor",
  WHATSAPP_PROVEEDOR: "WhatsApp del proveedor",
  API_PAQUETERIA: "API de paquetería",
  PORTAL_PROVEEDOR: "Portal de proveedores",
  MANUAL: "Captura de Compras",
};

/** Días de entrega cuando la orden no trae fecha: el mismo plazo con que el 10 crea una orden. */
export const PLAZO_DE_ENTREGA_POR_OMISION = 14;

/** Hasta dónde llega la lectura simulada: la entrega la confirma la recepción. */
const ETAPA_MAXIMA_SIMULADA: EtapaDePedido = "EN_REPARTO";
/** Fuentes que simula la lectura automática (las tres de la captura). */
const FUENTES_SIMULADAS: readonly FuenteDeAviso[] = [
  "CORREO_PROVEEDOR",
  "WHATSAPP_PROVEEDOR",
  "API_PAQUETERIA",
];
/** Probabilidad de que un pedido traiga novedad en la lectura del día. */
const PROBABILIDAD_DE_NOVEDAD = 0.6;
/** Probabilidad de que la novedad mueva la ETA. */
const PROBABILIDAD_DE_MOVER_ETA = 0.4;

function indiceDeEtapa(etapa: EtapaDePedido): number {
  return ETAPAS_DE_PEDIDO.indexOf(etapa);
}

function mayorFecha(a: FechaISO, b: FechaISO): FechaISO {
  return a > b ? a : b;
}

/** Una orden abierta: ni cancelada ni recibida por completo. */
export function pedidoAbierto(
  orden: Pick<OrdenCompra, "partidas" | "cancelada">,
): boolean {
  const estado = estadoDeOrden(orden);
  return estado === "EMITIDA" || estado === "RECIBIDA_PARCIAL";
}

/** Las órdenes abiertas (no canceladas y no recibidas). */
export function pedidosAbiertos<T extends Pick<OrdenCompra, "partidas" | "cancelada">>(
  ordenes: readonly T[],
): T[] {
  return ordenes.filter(pedidoAbierto);
}

/**
 * El seguimiento guardado de la orden o uno por omisión (decisión 3):
 * confirmado, con la ETA y la fecha comprometida en su fecha de entrega o, sin
 * ella, en su fecha más el plazo por omisión, y fuente manual.
 */
export function seguimientoDe(
  orden: Pick<OrdenCompra, "id" | "fecha" | "fechaEntrega">,
  seguimientos: readonly DatosDeSeguimiento[],
): DatosDeSeguimiento {
  const guardado = seguimientos.find((s) => s.ordenId === orden.id);
  if (guardado) {
    return guardado;
  }
  const fecha =
    orden.fechaEntrega ?? sumarDias(orden.fecha, PLAZO_DE_ENTREGA_POR_OMISION);
  return {
    ordenId: orden.id,
    etapa: "CONFIRMADO",
    eta: fecha,
    fechaComprometida: fecha,
    fuente: "MANUAL",
    bitacora: [],
  };
}

/** La etapa que se muestra: con la orden recibida es `ENTREGADO`, sin importar lo guardado. */
export function etapaEfectiva(
  seguimiento: Pick<SeguimientoDePedido, "etapa">,
  orden: Pick<OrdenCompra, "partidas" | "cancelada">,
): EtapaDePedido {
  return estadoDeOrden(orden) === "RECIBIDA" ? "ENTREGADO" : seguimiento.etapa;
}

/** El rótulo de la etapa: «Entregado, por recibir» si el aviso dice entregado y la orden sigue abierta. */
export function etiquetaDeEtapa(
  seguimiento: Pick<SeguimientoDePedido, "etapa">,
  orden: Pick<OrdenCompra, "partidas" | "cancelada">,
): string {
  if (seguimiento.etapa === "ENTREGADO" && pedidoAbierto(orden)) {
    return "Entregado, por recibir";
  }
  return ETIQUETA_ETAPA_PEDIDO[etapaEfectiva(seguimiento, orden)];
}

/**
 * Días de retraso: en un pedido abierto, de la fecha comprometida a la mayor
 * entre la ETA y hoy (cero si no la pasa); fuera de los abiertos, cero.
 */
export function retrasoEnDias(
  seguimiento: Pick<SeguimientoDePedido, "eta" | "fechaComprometida">,
  orden: Pick<OrdenCompra, "partidas" | "cancelada">,
  hoy: FechaISO,
): number {
  if (!pedidoAbierto(orden)) {
    return 0;
  }
  return Math.max(
    0,
    diasEntre(seguimiento.fechaComprometida, mayorFecha(seguimiento.eta, hoy)),
  );
}

export interface BackorderDePedidos {
  partidas: number;
  piezas: number;
}

/** Partidas y piezas por recibir de las órdenes abiertas (decisión 6). */
export function piezasEnBackorder(
  ordenes: readonly Pick<OrdenCompra, "partidas" | "cancelada">[],
): BackorderDePedidos {
  let partidas = 0;
  let piezas = 0;
  for (const orden of pedidosAbiertos(ordenes)) {
    for (const pendiente of pendientePorRecibir(orden)) {
      if (pendiente.pendiente <= 0) continue;
      partidas += 1;
      piezas += pendiente.pendiente;
    }
  }
  return { partidas, piezas };
}

/**
 * Aplica un aviso al seguimiento: la etapa nunca retrocede, la ETA no baja de
 * la fecha del aviso y la bitácora crece con una entrada. La fecha
 * comprometida no se toca (decisión 5).
 */
export function aplicarAviso<T extends DatosDeSeguimiento>(
  seguimiento: T,
  aviso: AvisoDePedido,
  momento: MomentoISO,
  usuarioId?: string,
): T {
  const texto = aviso.texto.trim();
  if (!texto) {
    throw new ErrorDeNegocio("Escribe qué dice el aviso.");
  }
  const etapa =
    aviso.etapa !== undefined &&
    indiceDeEtapa(aviso.etapa) > indiceDeEtapa(seguimiento.etapa)
      ? aviso.etapa
      : seguimiento.etapa;
  const eta =
    aviso.eta === undefined
      ? seguimiento.eta
      : mayorFecha(aviso.eta, momento.slice(0, 10));
  const evento: EventoDePedido = {
    momento,
    fuente: aviso.fuente,
    texto,
    ...(aviso.etapa === undefined ? {} : { etapa }),
    ...(aviso.eta === undefined ? {} : { eta }),
    ...(usuarioId === undefined ? {} : { usuarioId }),
  };
  return {
    ...seguimiento,
    etapa,
    eta,
    fuente: aviso.fuente,
    bitacora: [...seguimiento.bitacora, evento],
  };
}

/** Cambia la fecha que prometió el proveedor: exige motivo y deja la entrada en la bitácora. */
export function cambiarFechaComprometida<T extends DatosDeSeguimiento>(
  seguimiento: T,
  fecha: FechaISO,
  motivo: string,
  momento: MomentoISO,
  usuarioId: string,
): T {
  const limpio = motivo.trim();
  if (!limpio) {
    throw new ErrorDeNegocio("Escribe el motivo del cambio de la fecha comprometida.");
  }
  if (!fecha) {
    throw new ErrorDeNegocio("Elige la nueva fecha comprometida.");
  }
  if (fecha === seguimiento.fechaComprometida) {
    throw new ErrorDeNegocio("La fecha comprometida ya es esa.");
  }
  return {
    ...seguimiento,
    fechaComprometida: fecha,
    bitacora: [
      ...seguimiento.bitacora,
      {
        momento,
        fuente: "MANUAL",
        texto: `Fecha comprometida del ${formatFecha(seguimiento.fechaComprometida)} al ${formatFecha(fecha)}: ${limpio}`,
        usuarioId,
      },
    ],
  };
}

function leidoHoy(seguimiento: DatosDeSeguimiento, hoy: FechaISO): boolean {
  return seguimiento.bitacora.some((e) => e.automatico && e.momento.slice(0, 10) === hoy);
}

/** El resultado de una lectura simulada. */
export interface LecturaDeAvisos {
  /** Los seguimientos que la lectura movió, ya actualizados. */
  actualizados: DatosDeSeguimiento[];
  /** Pedidos abiertos que ya tenían su lectura automática de hoy. */
  yaLeidos: number;
}

/**
 * Rastreo automático simulado (decisión 7): para cada pedido abierto,
 * determinista por orden y día, puede avanzar la etapa (tope en `EN_REPARTO`)
 * y mover la ETA, con una entrada `automatico` en la bitácora. Nunca toca la
 * fecha comprometida y salta el seguimiento que ya tiene su lectura de hoy.
 */
export function leerAvisosSimulados(
  seguimientos: readonly DatosDeSeguimiento[],
  ordenes: readonly Pick<
    OrdenCompra,
    "id" | "fecha" | "fechaEntrega" | "partidas" | "cancelada"
  >[],
  hoy: FechaISO,
  momento: MomentoISO = `${hoy}T08:00:00`,
): LecturaDeAvisos {
  const actualizados: DatosDeSeguimiento[] = [];
  let yaLeidos = 0;
  const tope = indiceDeEtapa(ETAPA_MAXIMA_SIMULADA);
  for (const orden of pedidosAbiertos(ordenes)) {
    const seguimiento = seguimientoDe(orden, seguimientos);
    if (leidoHoy(seguimiento, hoy)) {
      yaLeidos += 1;
      continue;
    }
    const prng = crearPrng(semillaDeTexto(`${orden.id}|${hoy}`));
    if (!prng.prob(PROBABILIDAD_DE_NOVEDAD)) continue;
    const actual = indiceDeEtapa(seguimiento.etapa);
    const etapa =
      actual < tope
        ? ETAPAS_DE_PEDIDO[Math.min(tope, actual + prng.entero(1, 2))]
        : undefined;
    const eta = prng.prob(PROBABILIDAD_DE_MOVER_ETA)
      ? sumarDias(mayorFecha(seguimiento.eta, hoy), prng.entero(1, 5))
      : undefined;
    if (etapa === undefined && eta === undefined) continue;
    const fuente = prng.elegir(FUENTES_SIMULADAS);
    const partes = [
      etapa ? `pasó a ${ETIQUETA_ETAPA_PEDIDO[etapa].toLowerCase()}` : null,
      eta ? `nueva fecha estimada ${formatFecha(eta)}` : null,
    ].filter((p): p is string => p !== null);
    const leido = aplicarAviso(
      seguimiento,
      { fuente, texto: `Lectura automática: ${partes.join(", ")}.`, etapa, eta },
      momento,
    );
    const ultimo = leido.bitacora.length - 1;
    leido.bitacora[ultimo] = { ...leido.bitacora[ultimo], automatico: true };
    actualizados.push(leido);
  }
  return { actualizados, yaLeidos };
}

/**
 * El resumen legible de una lectura: «3 pedidos actualizados, 1 con retraso»,
 * o «Sin novedades» si no se movió nada.
 */
export function resumenDeLectura(
  lectura: LecturaDeAvisos,
  ordenes: readonly Pick<OrdenCompra, "id" | "partidas" | "cancelada">[],
  hoy: FechaISO,
): string {
  const cuantos = lectura.actualizados.length;
  if (cuantos === 0) {
    return "Sin novedades";
  }
  const porId = new Map(ordenes.map((o) => [o.id, o]));
  const conRetraso = lectura.actualizados.filter((s) => {
    const orden = porId.get(s.ordenId);
    return orden !== undefined && retrasoEnDias(s, orden, hoy) > 0;
  }).length;
  const base = `${cuantos} ${cuantos === 1 ? "pedido actualizado" : "pedidos actualizados"}`;
  return conRetraso > 0 ? `${base}, ${conRetraso} con retraso` : base;
}
