import type { TonoChip } from "@/components/shared";
// Reglas y tipos sin el servicio: `demo.ts`, que carga el manifiesto, llega hasta
// aquí, y el servicio de autorizaciones lee el registro de módulos (C1.10).
import { autorizacionVigente } from "@/nucleo/autorizaciones/reglas";
import type { Autorizacion } from "@/nucleo/autorizaciones/tipos";
import { anioDe } from "@/nucleo/fechas";

import type { OrdenDeMantenimiento, PresupuestoDeMantenimiento } from "./tipos";

/*
 * Presupuesto anual por centro y sobregiro (decisiones 5 y 6), portado de las
 * reglas de finco: lo que cuenta, el nivel y cuándo se pide, se cancela o
 * bloquea la autorización.
 */

/** Tipo de la autorización de sobregiro en la bandeja. */
export const TIPO_AUTORIZACION_SOBREGIRO = "mantenimiento.sobregiro";

/** El único paso de la autorización de sobregiro. */
export const PASO_SOBREGIRO = {
  permiso: "mantenimiento.sobregiros.autorizar",
  etiqueta: "Autorizar el sobregiro",
} as const;

/** Desde esta fracción del presupuesto el consumo es alerta. */
export const UMBRAL_ALERTA = 0.8;

export type NivelPresupuesto = "NORMAL" | "ALERTA" | "SOBREGIRO";

export const ETIQUETA_NIVEL: Readonly<Record<NivelPresupuesto, string>> = {
  NORMAL: "En rango",
  ALERTA: "En alerta",
  SOBREGIRO: "Sobregiro",
};

export const TONO_NIVEL: Readonly<Record<NivelPresupuesto, TonoChip>> = {
  NORMAL: "verde",
  ALERTA: "ambar",
  SOBREGIRO: "rojo",
};

type OrdenConCosto = Pick<OrdenDeMantenimiento, "costoReal" | "costoEstimado">;
type OrdenDelPresupuesto = Pick<
  OrdenDeMantenimiento,
  "id" | "centroId" | "estatus" | "fechaProgramada" | "costoReal" | "costoEstimado"
>;

/** Lo que cuesta una orden: el costo real si ya lo tiene, si no el estimado. */
export function montoDeOrden(orden: OrdenConCosto): number {
  return orden.costoReal ?? orden.costoEstimado;
}

/** La autorización de sobregiro vigente de una orden (la más reciente). */
export function sobregiroVigente(
  ordenId: string,
  autorizaciones: readonly Autorizacion[],
): Autorizacion | undefined {
  return autorizacionVigente(TIPO_AUTORIZACION_SOBREGIRO, ordenId, autorizaciones);
}

/**
 * ¿Pesa en el presupuesto? No cuenta lo cancelado ni lo que espera o perdió
 * su autorización de sobregiro (PENDIENTE, RECHAZADA o CANCELADA).
 */
export function cuentaEnPresupuesto(
  orden: Pick<OrdenDeMantenimiento, "id" | "estatus">,
  autorizaciones: readonly Autorizacion[],
): boolean {
  if (orden.estatus === "CANCELADA") return false;
  const vigente = sobregiroVigente(orden.id, autorizaciones);
  return vigente === undefined || vigente.estado === "AUTORIZADA";
}

/** Consumo del presupuesto de un centro en un año; `excluirId` deja fuera una orden. */
export function consumoDelCentro(
  centroId: string,
  anio: number,
  ordenes: readonly OrdenDelPresupuesto[],
  autorizaciones: readonly Autorizacion[],
  excluirId?: string,
): number {
  return ordenes
    .filter(
      (orden) =>
        orden.centroId === centroId &&
        orden.id !== excluirId &&
        anioDe(orden.fechaProgramada) === anio &&
        cuentaEnPresupuesto(orden, autorizaciones),
    )
    .reduce((suma, orden) => suma + montoDeOrden(orden), 0);
}

/** Lo que queda; negativo si ya se pasó. */
export function disponibleDe(monto: number, consumo: number): number {
  return monto - consumo;
}

/** Alerta desde el 80% del monto; sobregiro por encima del 100%. */
export function nivelPresupuesto(monto: number, consumo: number): NivelPresupuesto {
  if (consumo > monto) return "SOBREGIRO";
  return monto > 0 && consumo / monto >= UMBRAL_ALERTA ? "ALERTA" : "NORMAL";
}

/** Fracción usada del monto (0 sin monto). */
export function fraccionUsada(monto: number, consumo: number): number {
  return monto > 0 ? consumo / monto : 0;
}

/** El presupuesto de un centro en un año, si se capturó. */
export function presupuestoDe(
  centroId: string,
  anio: number,
  presupuestos: readonly PresupuestoDeMantenimiento[],
): PresupuestoDeMantenimiento | undefined {
  return presupuestos.find((p) => p.centroId === centroId && p.anio === anio);
}

/**
 * Cuánto se pasa la orden del presupuesto, midiéndola contra el consumo del
 * resto de las órdenes del centro. 0 si cabe o si el centro no tiene presupuesto.
 */
export function excedenteSobregiro(
  orden: OrdenConCosto,
  presupuesto: Pick<PresupuestoDeMantenimiento, "monto"> | undefined,
  consumoSinLaOrden: number,
): number {
  if (!presupuesto) return 0;
  return Math.max(0, consumoSinLaOrden + montoDeOrden(orden) - presupuesto.monto);
}

/**
 * El excedente de una orden con los datos del módulo: ubica su presupuesto y
 * mide el resto. Una orden aún sin guardar no trae id.
 */
export function excedenteDeOrden(
  orden: Omit<OrdenDelPresupuesto, "id"> & { id?: string },
  ordenes: readonly OrdenDelPresupuesto[],
  presupuestos: readonly PresupuestoDeMantenimiento[],
  autorizaciones: readonly Autorizacion[],
): number {
  const anio = anioDe(orden.fechaProgramada);
  const consumo = consumoDelCentro(
    orden.centroId,
    anio,
    ordenes,
    autorizaciones,
    orden.id,
  );
  return excedenteSobregiro(
    orden,
    presupuestoDe(orden.centroId, anio, presupuestos),
    consumo,
  );
}

/** Qué hacer con la autorización al crear o editar una orden programada. */
export type AccionAlGuardar = "NINGUNA" | "SOLICITAR" | "REEMPLAZAR";

/**
 * Al crear una orden, o al editar su costo, centro o fecha (decisión 6): si se
 * pasa y no hay una autorización PENDIENTE o AUTORIZADA que cubra el excedente,
 * se solicita. Una PENDIENTE de menor importe solo la reemplaza su solicitante;
 * a cualquier otro se le responde con un error.
 */
export function accionAlGuardar(
  excedente: number,
  vigente: Autorizacion | undefined,
  usuarioId: string | undefined,
): AccionAlGuardar | { error: string } {
  if (excedente <= 0) return "NINGUNA";
  const cubre =
    vigente !== undefined &&
    (vigente.estado === "PENDIENTE" || vigente.estado === "AUTORIZADA") &&
    (vigente.importe ?? 0) >= excedente;
  if (cubre) return "NINGUNA";
  if (vigente?.estado === "PENDIENTE") {
    return vigente.solicitadaPor === usuarioId
      ? "REEMPLAZAR"
      : {
          error:
            "La orden tiene un sobregiro pendiente por otro importe; solo quien lo solicitó puede cancelarlo y volver a pedirlo.",
        };
  }
  return "SOLICITAR";
}

/** Situación del sobregiro de una orden, para su detalle. */
export type SituacionSobregiro =
  "SIN_SOBREGIRO" | "POR_SOLICITAR" | "PENDIENTE" | "AUTORIZADA" | "RECHAZADA";

/**
 * La CANCELADA cuenta como RECHAZADA: la orden queda bloqueada con «Solicitar
 * de nuevo» y «Cancelar orden». Sin autorización, se pide si hay excedente.
 */
export function situacionSobregiro(
  excedente: number,
  vigente: Autorizacion | undefined,
): SituacionSobregiro {
  if (vigente === undefined) return excedente > 0 ? "POR_SOLICITAR" : "SIN_SOBREGIRO";
  if (vigente.estado === "CANCELADA") return "RECHAZADA";
  return vigente.estado;
}

/** Qué pasa al iniciar una orden programada. */
export type AccionAlIniciar = "INICIAR" | "BLOQUEAR" | "SOLICITAR_Y_BLOQUEAR";

/**
 * Iniciar exige que el sobregiro esté autorizado (decisión 6): si existe la
 * autorización vigente y no está AUTORIZADA (PENDIENTE, RECHAZADA o CANCELADA),
 * bloquea; si la orden se pasa y no tiene ninguna (p. ej. la generó la tarea
 * de preventivos), se solicita en ese momento y queda bloqueada.
 */
export function accionAlIniciar(
  excedente: number,
  vigente: Autorizacion | undefined,
): AccionAlIniciar {
  const situacion = situacionSobregiro(excedente, vigente);
  if (situacion === "PENDIENTE" || situacion === "RECHAZADA") return "BLOQUEAR";
  if (situacion === "POR_SOLICITAR") return "SOLICITAR_Y_BLOQUEAR";
  return "INICIAR";
}

/** Qué hacer con la solicitud PENDIENTE al cancelar la orden, según quién cancela. */
export type AccionAlCancelar = "NINGUNA" | "CANCELAR" | "DEJAR";

export function accionAlCancelar(
  vigente: Autorizacion | undefined,
  usuarioId: string,
): AccionAlCancelar {
  if (vigente?.estado !== "PENDIENTE") return "NINGUNA";
  return vigente.solicitadaPor === usuarioId ? "CANCELAR" : "DEJAR";
}

/** Adónde lleva la solicitud: el detalle de la orden en la pantalla Órdenes. */
export function rutaDeOrden(ordenId: string): string {
  return `/mantenimiento/ordenes?id=${ordenId}`;
}

/** Lo que se manda a la bandeja al pedir el sobregiro de una orden (un paso, importe = excedente). */
export function solicitudDeSobregiro(
  orden: Pick<OrdenDeMantenimiento, "id" | "folio" | "titulo">,
  centro: string,
  excedente: number,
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
    tipo: TIPO_AUTORIZACION_SOBREGIRO,
    titulo: `Sobregiro de mantenimiento · ${orden.folio}`,
    detalle: `«${orden.titulo}» deja al centro ${centro} por encima de su presupuesto anual.`,
    importe: excedente,
    motivo,
    origen: { id: orden.id, ruta: rutaDeOrden(orden.id), etiqueta: orden.folio },
    pasos: [{ ...PASO_SOBREGIRO }],
  };
}
