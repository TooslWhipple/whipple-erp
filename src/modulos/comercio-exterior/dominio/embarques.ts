import type { SeveridadAlerta } from "@/nucleo/alertas/tipos";
import { diasEntre } from "@/nucleo/fechas";
import { formatCantidad, formatFecha, normalizarBusqueda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { esActivo } from "./estados";
import type { Contenedor, Embarque, EstadoDeEmbarque } from "./tipos";

/*
 * Reglas de la pantalla de embarques (decisiones 4, 11 y 12): indicadores,
 * búsqueda, alertas y validación de la captura. Puras: reciben `hoy`.
 */

export interface IndicadoresDeEmbarques {
  activos: number;
  /** En tránsito marítimo. */
  enAgua: number;
  /** En puerto de origen o en aduana. */
  enPuertoOAduana: number;
  /** Contenedores de los embarques activos. */
  contenedoresEnCurso: number;
}

/** Las cuatro tarjetas de la captura (decisión 12). */
export function indicadoresDeEmbarques(
  embarques: readonly Embarque[],
): IndicadoresDeEmbarques {
  const activos = embarques.filter((e) => esActivo(e.estado));
  return {
    activos: activos.length,
    enAgua: embarques.filter((e) => e.estado === "EN_TRANSITO").length,
    enPuertoOAduana: embarques.filter(
      (e) => e.estado === "PUERTO_ORIGEN" || e.estado === "EN_ADUANA",
    ).length,
    contenedoresEnCurso: activos.reduce((suma, e) => suma + e.contenedores.length, 0),
  };
}

/** Valor de un filtro de lista sin elegir. */
export const TODOS = "todos";

export interface FiltrosDeEmbarques {
  texto: string;
  estado: EstadoDeEmbarque | typeof TODOS;
  naviera: string;
}

export const SIN_FILTROS: FiltrosDeEmbarques = {
  texto: "",
  estado: TODOS,
  naviera: TODOS,
};

/** Busca sin acentos ni mayúsculas en referencia, contenedor, BL, booking y naviera, y filtra por estado y naviera. */
export function filtrarEmbarques(
  embarques: readonly Embarque[],
  filtros: FiltrosDeEmbarques,
): Embarque[] {
  const texto = normalizarBusqueda(filtros.texto);
  return embarques.filter((e) => {
    if (filtros.estado !== TODOS && e.estado !== filtros.estado) return false;
    if (filtros.naviera !== TODOS && e.naviera !== filtros.naviera) return false;
    if (texto === "") return true;
    return [
      e.referencia,
      e.bl,
      e.booking,
      e.naviera,
      ...e.contenedores.map((c) => c.numero),
    ]
      .map(normalizarBusqueda)
      .some((campo) => campo.includes(texto));
  });
}

/** Las navieras que aparecen en los embarques, en orden alfabético, para el filtro. */
export function navierasEn(embarques: readonly Embarque[]): string[] {
  return [...new Set(embarques.map((e) => e.naviera))].sort((a, b) => a.localeCompare(b));
}

export const REGLA_ETA_VENCIDA = "comercio-exterior.eta-vencida";
export const REGLA_ADUANA_DETENIDA = "comercio-exterior.aduana-detenida";

export const ETIQUETA_REGLA_DE_EMBARQUE: Record<
  typeof REGLA_ETA_VENCIDA | typeof REGLA_ADUANA_DETENIDA,
  string
> = {
  [REGLA_ETA_VENCIDA]: "Embarques con ETA vencida",
  [REGLA_ADUANA_DETENIDA]: "Embarques detenidos en aduana",
};

/** Días de retraso de la ETA desde los que la alerta es urgente. */
export const DIAS_ETA_URGENTE = 7;
/** Días en aduana desde los que el embarque alerta. */
export const DIAS_ADUANA_PARA_ALERTA = 5;
/** Días en aduana desde los que la alerta es urgente. */
export const DIAS_ADUANA_URGENTE = 10;

/** Los estados antes de llegar a puerto: ahí una ETA pasada es un retraso. */
const ESTADOS_ANTES_DE_PUERTO: readonly EstadoDeEmbarque[] = [
  "FABRICACION",
  "PUERTO_ORIGEN",
  "EN_TRANSITO",
];

export interface AlertaDeEmbarque {
  regla: keyof typeof ETIQUETA_REGLA_DE_EMBARQUE;
  severidad: SeveridadAlerta;
  detalle: string;
}

/**
 * La alerta del embarque, si la tiene (decisión 11): ETA vencida antes de
 * llegar a puerto, o demasiados días en aduana. Una sola regla por estado,
 * así que nunca coinciden. La usan la tabla y las alertas del módulo.
 */
export function alertaDeEmbarque(
  embarque: Pick<Embarque, "estado" | "eta" | "estadoDesde">,
  hoy: FechaISO,
): AlertaDeEmbarque | undefined {
  if (ESTADOS_ANTES_DE_PUERTO.includes(embarque.estado)) {
    const retraso = diasEntre(embarque.eta, hoy);
    if (retraso <= 0) return undefined;
    return {
      regla: REGLA_ETA_VENCIDA,
      severidad: retraso >= DIAS_ETA_URGENTE ? "URGENTE" : "ATENCION",
      detalle: `La ETA era el ${formatFecha(embarque.eta)}: lleva ${formatCantidad(retraso, "día", "días")} de retraso.`,
    };
  }
  if (embarque.estado === "EN_ADUANA") {
    const dias = diasEntre(embarque.estadoDesde, hoy);
    if (dias < DIAS_ADUANA_PARA_ALERTA) return undefined;
    return {
      regla: REGLA_ADUANA_DETENIDA,
      severidad: dias >= DIAS_ADUANA_URGENTE ? "URGENTE" : "ATENCION",
      detalle: `Lleva ${formatCantidad(dias, "día", "días")} en aduana, desde el ${formatFecha(embarque.estadoDesde)}.`,
    };
  }
  return undefined;
}

/** Lo que se captura de un embarque y valida `validarEmbarque`. */
export type DatosValidablesDeEmbarque = Pick<
  Embarque,
  "booking" | "bl" | "etd" | "eta"
> & {
  contenedores: readonly Contenedor[];
};

export interface ErrorDeEmbarque {
  campo: "contenedores" | "booking" | "bl" | "eta";
  /** En un error de contenedor, cuál de ellos. */
  indice?: number;
  motivo: string;
}

/** Número de contenedor para comparar: sin espacios y en mayúsculas. */
export function normalizarContenedor(numero: string): string {
  return numero.replace(/\s+/g, "").toUpperCase();
}

/**
 * Al menos un contenedor, con número y sin repetirse; booking y BL; ETA no
 * anterior a la ETD (decisión 4). `null` si todo es válido.
 */
export function validarEmbarque(
  datos: DatosValidablesDeEmbarque,
): ErrorDeEmbarque | null {
  if (datos.contenedores.length === 0) {
    return { campo: "contenedores", motivo: "Agrega al menos un contenedor." };
  }
  const vistos = new Set<string>();
  for (const [indice, contenedor] of datos.contenedores.entries()) {
    const numero = normalizarContenedor(contenedor.numero);
    if (numero === "") {
      return {
        campo: "contenedores",
        indice,
        motivo: "Escribe el número del contenedor.",
      };
    }
    if (vistos.has(numero)) {
      return {
        campo: "contenedores",
        indice,
        motivo: `El contenedor ${numero} está repetido.`,
      };
    }
    vistos.add(numero);
  }
  if (datos.booking.trim() === "") {
    return { campo: "booking", motivo: "Escribe el número de booking." };
  }
  if (datos.bl.trim() === "") {
    return { campo: "bl", motivo: "Escribe el BL (conocimiento de embarque)." };
  }
  if (datos.eta < datos.etd) {
    return { campo: "eta", motivo: "La ETA no puede ser anterior a la ETD." };
  }
  return null;
}
