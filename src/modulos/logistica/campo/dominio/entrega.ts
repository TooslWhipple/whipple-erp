import type { ArchivoAdjunto } from "@/nucleo/archivos";
import type { EntidadDeSucursal, MomentoISO } from "@/nucleo/tipos";

/*
 * La entrega de una parada de reparto (decisiones 3 y 4 del sub-plan 11b;
 * diseño propio, por validar con Allan). Lo que el operador captura vive en
 * una fila por parada, sin tocar `Pedido` ni la ruta: la evidencia es una
 * lista de fichas de archivo (el contenido va a IndexedDB), la firma es
 * simulada (nombre y hora) y la encuesta es opcional.
 */

export interface FirmaDeEntrega {
  nombre: string;
  firmadaEn: MomentoISO;
}

export type CalificacionDeEntrega = 1 | 2 | 3 | 4 | 5;

export interface EncuestaDeEntrega {
  calificacion: CalificacionDeEntrega;
  comentario?: string;
}

export interface EntregaDeParada extends EntidadDeSucursal {
  rutaId: string;
  paradaId: string;
  clienteId: string;
  pedidoId?: string;
  evidencia: ArchivoAdjunto[];
  firma?: FirmaDeEntrega;
  encuesta?: EncuestaDeEntrega;
  motivoDeNoEntrega?: string;
}

export type MotivoDeNoEntrega =
  "CLIENTE_AUSENTE" | "RECHAZO" | "CERRADO" | "DIRECCION_INCORRECTA" | "OTRO";

export const MOTIVOS_DE_NO_ENTREGA: readonly MotivoDeNoEntrega[] = [
  "CLIENTE_AUSENTE",
  "RECHAZO",
  "CERRADO",
  "DIRECCION_INCORRECTA",
  "OTRO",
];

export const ETIQUETA_MOTIVO_DE_NO_ENTREGA: Readonly<Record<MotivoDeNoEntrega, string>> =
  {
    CLIENTE_AUSENTE: "Cliente ausente",
    RECHAZO: "Rechazó la mercancía",
    CERRADO: "Obra o domicilio cerrado",
    DIRECCION_INCORRECTA: "Dirección incorrecta",
    OTRO: "Otro",
  };

/** Calificaciones de la encuesta, de la peor a la mejor. */
export const CALIFICACIONES_DE_ENTREGA: readonly CalificacionDeEntrega[] = [
  1, 2, 3, 4, 5,
];

/** Si el número es una calificación válida de la encuesta (entera de 1 a 5). */
export function esCalificacion(valor: number): valor is CalificacionDeEntrega {
  return CALIFICACIONES_DE_ENTREGA.some((c) => c === valor);
}

/** Largo máximo del comentario de la encuesta. */
export const MAXIMO_COMENTARIO_ENCUESTA = 280;

export type PermisoDeEntrega = { puede: true } | { puede: false; motivo: string };

/**
 * Una parada se marca entregada con al menos una foto de evidencia y la firma
 * de recibido; sin fila de entrega todavía, faltan las dos.
 */
export function puedeMarcarEntregada(
  entrega: Pick<EntregaDeParada, "evidencia" | "firma"> | undefined,
): PermisoDeEntrega {
  const sinFoto = (entrega?.evidencia.length ?? 0) === 0;
  const sinFirma = !entrega?.firma;
  if (sinFoto && sinFirma) {
    return {
      puede: false,
      motivo: "Faltan la foto de evidencia y la firma de recibido.",
    };
  }
  if (sinFoto) return { puede: false, motivo: "Falta la foto de evidencia." };
  if (sinFirma) return { puede: false, motivo: "Falta la firma de recibido." };
  return { puede: true };
}

export type ValidacionDeEncuesta =
  { valido: true; encuesta: EncuestaDeEntrega } | { valido: false; motivo: string };

/**
 * Calificación entera de 1 a 5 y comentario de hasta 280 caracteres. Si es
 * válida devuelve la encuesta que se guarda: la calificación ya tipada y el
 * comentario recortado, o sin comentario si quedó vacío.
 */
export function validarEncuesta(encuesta: {
  calificacion: number;
  comentario?: string;
}): ValidacionDeEncuesta {
  const { calificacion } = encuesta;
  if (!esCalificacion(calificacion)) {
    return { valido: false, motivo: "La calificación va de 1 a 5." };
  }
  const comentario = (encuesta.comentario ?? "").trim();
  if (comentario.length > MAXIMO_COMENTARIO_ENCUESTA) {
    return {
      valido: false,
      motivo: `El comentario admite hasta ${MAXIMO_COMENTARIO_ENCUESTA} caracteres.`,
    };
  }
  return {
    valido: true,
    encuesta: { calificacion, ...(comentario ? { comentario } : {}) },
  };
}

export interface EleccionDeMotivo {
  clave: MotivoDeNoEntrega;
  /** Solo con «Otro»: el texto libre. */
  detalle?: string;
}

/**
 * Motivo de la lista, o «Otro» con texto no vacío. Si es válido devuelve el
 * texto que se guarda en la parada: la etiqueta, o el texto libre.
 */
export function validarMotivoDeNoEntrega(
  eleccion: EleccionDeMotivo,
): { valido: true; texto: string } | { valido: false; motivo: string } {
  if (!MOTIVOS_DE_NO_ENTREGA.includes(eleccion.clave)) {
    return { valido: false, motivo: "Elige un motivo de la lista." };
  }
  if (eleccion.clave === "OTRO") {
    const detalle = eleccion.detalle?.trim() ?? "";
    if (!detalle) {
      return { valido: false, motivo: "Escribe por qué no se entregó." };
    }
    return { valido: true, texto: detalle };
  }
  return { valido: true, texto: ETIQUETA_MOTIVO_DE_NO_ENTREGA[eleccion.clave] };
}
