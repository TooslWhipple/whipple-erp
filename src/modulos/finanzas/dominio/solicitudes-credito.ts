import type { TonoChip } from "@/components/shared";
import { formatMoneda } from "@/nucleo/formato";
import { crearPrng, semillaDeTexto } from "@/nucleo/prng";
import { esRfcValido, normalizarRfc } from "@/nucleo/rfc";
import type { EntidadDeSucursal, MomentoISO } from "@/nucleo/tipos";

/*
 * Solicitudes de crédito (decisiones 14 y 15 del sub-plan 09 del catálogo
 * 88), con la lógica de FolySoft (`credit-application` y
 * `credit-approval-config`). La validación de identidad, el buró y la
 * aseguradora son simulados y deterministas por RFC; la regla de la línea
 * sugerida es diseño propio, por validar con Allan.
 */

export type EstadoSolicitud = "BORRADOR" | "PENDIENTE" | "ACEPTADA" | "RECHAZADA";

/** `NUEVO`: aún no es cliente. `AMPLIACION`: cliente existente. */
export type TipoSolicitud = "NUEVO" | "AMPLIACION";

export type ResultadoValidacion = "APRUEBA" | "REVISAR";

export interface ValidacionSimulada {
  rfc: ResultadoValidacion;
  ine: ResultadoValidacion;
  pruebaDeVida: ResultadoValidacion;
  /** Score de buró, de 450 a 850. */
  score: number;
  aseguradora: ResultadoValidacion;
}

export interface SolicitudDeCredito extends EntidadDeSucursal {
  /** `SC-AAAA-NNNN`. */
  folio: string;
  tipo: TipoSolicitud;
  estado: EstadoSolicitud;
  nombre: string;
  rfc: string;
  telefono?: string;
  correo?: string;
  domicilio?: string;
  ventasMensuales: number;
  /** Solo en una ampliación. */
  clienteId?: string;
  validacion?: ValidacionSimulada;
  lineaSugerida?: number;
  plazoSugerido?: number;
  montoAprobado?: number;
  motivoRechazo?: string;
  /** Cuándo se envió a revisión. */
  enviadaEn?: MomentoISO;
  resueltaEn?: MomentoISO;
  /** La línea que creó o amplió al aceptarse. */
  lineaId?: string;
}

export const ESTADOS_SOLICITUD: readonly EstadoSolicitud[] = [
  "BORRADOR",
  "PENDIENTE",
  "ACEPTADA",
  "RECHAZADA",
];

export const ETIQUETA_ESTADO_SOLICITUD: Record<EstadoSolicitud, string> = {
  BORRADOR: "Borrador",
  PENDIENTE: "Pendiente",
  ACEPTADA: "Aceptada",
  RECHAZADA: "Rechazada",
};

export const TONO_ESTADO_SOLICITUD: Record<EstadoSolicitud, TonoChip> = {
  BORRADOR: "neutro",
  PENDIENTE: "ambar",
  ACEPTADA: "verde",
  RECHAZADA: "rojo",
};

export const ETIQUETA_TIPO_SOLICITUD: Record<TipoSolicitud, string> = {
  NUEVO: "Nuevo",
  AMPLIACION: "Ampliación",
};

export const ETIQUETA_RESULTADO_VALIDACION: Record<ResultadoValidacion, string> = {
  APRUEBA: "Aprueba",
  REVISAR: "Revisar",
};

/** Mínimo y máximo de una línea aprobada (como `credit-approval-config`). */
export const limitesDeLinea = { minimo: 10_000, maximo: 1_000_000 } as const;

/** La línea sugerida se redondea a múltiplos de esta cantidad. */
const REDONDEO_LINEA = 5_000;

/** Score por debajo del cual se recomienda rechazar. */
export const SCORE_MINIMO = 500;

const TRANSICIONES: Record<EstadoSolicitud, readonly EstadoSolicitud[]> = {
  BORRADOR: ["PENDIENTE"],
  PENDIENTE: ["ACEPTADA", "RECHAZADA"],
  ACEPTADA: [],
  RECHAZADA: [],
};

export function transicionValida(de: EstadoSolicitud, a: EstadoSolicitud): boolean {
  return TRANSICIONES[de].includes(a);
}

/** Lo que le falta a una solicitud para enviarse a revisión; vacío si está completa. */
export function faltantesParaEnviar(
  solicitud: Pick<
    SolicitudDeCredito,
    "nombre" | "telefono" | "domicilio" | "rfc" | "ventasMensuales"
  >,
): string[] {
  const faltantes: string[] = [];
  if (!solicitud.nombre.trim()) faltantes.push("Nombre");
  if (!solicitud.telefono?.trim()) faltantes.push("Teléfono");
  if (!solicitud.domicilio?.trim()) faltantes.push("Domicilio");
  if (!esRfcValido(solicitud.rfc)) faltantes.push("RFC válido");
  if (!Number.isFinite(solicitud.ventasMensuales) || solicitud.ventasMensuales <= 0) {
    faltantes.push("Ventas mensuales estimadas");
  }
  return faltantes;
}

/**
 * Validación simulada de identidad, buró y aseguradora: la misma para el
 * mismo RFC. El score va de 450 a 850; la aseguradora cubre desde 600.
 */
export function simularValidacion(rfc: string): ValidacionSimulada {
  const normalizado = normalizarRfc(rfc);
  const prng = crearPrng(semillaDeTexto(`credito|${normalizado}`));
  const score = prng.entero(450, 850);
  return {
    rfc: esRfcValido(normalizado) ? "APRUEBA" : "REVISAR",
    ine: prng.prob(0.92) ? "APRUEBA" : "REVISAR",
    pruebaDeVida: prng.prob(0.95) ? "APRUEBA" : "REVISAR",
    score,
    aseguradora: score >= 600 ? "APRUEBA" : "REVISAR",
  };
}

/** Veces las ventas mensuales que se sugieren de línea según el score (decisión 14). */
function factorDeScore(score: number): number {
  if (score < SCORE_MINIMO) return 0;
  if (score < 600) return 1;
  if (score < 700) return 1.5;
  if (score < 750) return 2;
  return 3;
}

/**
 * Línea sugerida: ventas mensuales por el factor del score, redondeada a
 * 5 000 y acotada entre el mínimo y el máximo. Con score menor a 500, cero:
 * se recomienda rechazar.
 */
export function lineaSugerida(score: number, ventasMensuales: number): number {
  const factor = factorDeScore(score);
  if (factor === 0 || ventasMensuales <= 0) return 0;
  const redondeada =
    Math.round((ventasMensuales * factor) / REDONDEO_LINEA) * REDONDEO_LINEA;
  return Math.min(limitesDeLinea.maximo, Math.max(limitesDeLinea.minimo, redondeada));
}

/** Plazo sugerido en días: 15 con score bajo, 30 medio y 45 alto; cero si se recomienda rechazar. */
export function plazoSugerido(score: number): number {
  if (score < SCORE_MINIMO) return 0;
  if (score < 600) return 15;
  if (score < 700) return 30;
  return 45;
}

/** Por qué un monto aprobado no vale, o `null` si está dentro de los límites. */
export function errorDeMontoAprobado(monto: number): string | null {
  if (!Number.isFinite(monto) || monto < limitesDeLinea.minimo) {
    return `El monto aprobado debe ser de al menos ${formatMoneda(limitesDeLinea.minimo)}.`;
  }
  if (monto > limitesDeLinea.maximo) {
    return `El monto aprobado no puede pasar de ${formatMoneda(limitesDeLinea.maximo)}.`;
  }
  return null;
}

/**
 * Por qué no se puede aceptar la solicitud, o `undefined` si sí: solo se
 * acepta una pendiente, y no una con rechazo recomendado (línea sugerida cero).
 */
export function motivoParaNoAceptar(
  solicitud: Pick<SolicitudDeCredito, "estado" | "lineaSugerida">,
): string | undefined {
  if (solicitud.estado !== "PENDIENTE") {
    return "Solo se acepta una solicitud pendiente de revisión.";
  }
  if (!solicitud.lineaSugerida) {
    return "La validación recomienda rechazar: el score de buró es menor a 500 y la línea sugerida es cero.";
  }
  return undefined;
}
