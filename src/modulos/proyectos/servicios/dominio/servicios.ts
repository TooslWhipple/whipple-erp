import type { TonoChip } from "@/components/shared";
import { diasEntre, sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type {
  EstadoDeEtapa,
  EtapaDeServicio,
  IdEtapaDeServicio,
  LineaDeServicio,
  ServicioContratado,
  TipoDeServicio,
} from "./tipos";

/*
 * Reglas de un servicio contratado (decisiones 2 y 5 del sub-plan 16): las
 * seis etapas fijas, su estado visible y el orden en que se avanzan. Diseño
 * propio, por validar con Allan.
 */

/** Prefijo del folio de un servicio: «SRV-AAAA-NNNN». */
export const PREFIJO_FOLIO_SERVICIO = "SRV";

/** Las seis etapas, en el orden en que se cumplen. */
export const ETAPAS_DE_SERVICIO: readonly IdEtapaDeServicio[] = [
  "CONTRATO",
  "ORDEN",
  "SITIO",
  "INSTALACION",
  "DEVOLUCION",
  "EVIDENCIAS",
];

export const ETIQUETA_ETAPA_DE_SERVICIO: Readonly<Record<IdEtapaDeServicio, string>> = {
  CONTRATO: "Contrato / partida",
  ORDEN: "Orden de servicio",
  SITIO: "Sitio",
  INSTALACION: "Instalación",
  DEVOLUCION: "Devolución",
  EVIDENCIAS: "Evidencias",
};

export const TIPOS_DE_SERVICIO: readonly TipoDeServicio[] = [
  "ARRENDAMIENTO",
  "PROYECTO_BAJO_CONTRATO",
  "SERVICIO_BAJO_CONTRATO",
];

export const ETIQUETA_TIPO_DE_SERVICIO: Readonly<Record<TipoDeServicio, string>> = {
  ARRENDAMIENTO: "Arrendamiento",
  PROYECTO_BAJO_CONTRATO: "Proyecto bajo contrato",
  SERVICIO_BAJO_CONTRATO: "Servicio bajo contrato",
};

export const LINEAS_DE_SERVICIO: readonly LineaDeServicio[] = [
  "RENTA_DE_EQUIPO",
  "INSTALACION",
  "MANTENIMIENTO",
  "INSPECCION",
];

export const ETIQUETA_LINEA_DE_SERVICIO: Readonly<Record<LineaDeServicio, string>> = {
  RENTA_DE_EQUIPO: "Renta de equipo",
  INSTALACION: "Instalación",
  MANTENIMIENTO: "Mantenimiento",
  INSPECCION: "Inspección y certificación",
};

/** Los tres estados guardados más «Atención», que se deriva de la fecha plan. */
export type EstadoVisibleDeEtapa = EstadoDeEtapa | "ATENCION";

export const ETIQUETA_ESTADO_DE_ETAPA: Readonly<Record<EstadoVisibleDeEtapa, string>> = {
  PENDIENTE: "Pendiente",
  EN_CURSO: "En curso",
  COMPLETA: "Completa",
  ATENCION: "Atención",
};

export const TONO_ESTADO_DE_ETAPA: Readonly<Record<EstadoVisibleDeEtapa, TonoChip>> = {
  PENDIENTE: "neutro",
  EN_CURSO: "azul",
  COMPLETA: "verde",
  ATENCION: "ambar",
};

/** «Atención» si la etapa no está completa y su fecha plan ya pasó. */
export function estadoVisibleDeEtapa(
  etapa: Pick<EtapaDeServicio, "estado" | "fechaPlan">,
  hoy: FechaISO,
): EstadoVisibleDeEtapa {
  return etapa.estado !== "COMPLETA" && etapa.fechaPlan < hoy ? "ATENCION" : etapa.estado;
}

/** Cerrado = sus seis etapas completas; el resto está activo. */
export function estaCerrado(servicio: Pick<ServicioContratado, "etapas">): boolean {
  return servicio.etapas.every((etapa) => etapa.estado === "COMPLETA");
}

export interface EtapaActual {
  etapa: EtapaDeServicio;
  estado: EstadoVisibleDeEtapa;
}

/** La primera etapa sin completar, con su estado visible; `undefined` si el servicio está cerrado. */
export function etapaActual(
  servicio: Pick<ServicioContratado, "etapas">,
  hoy: FechaISO,
): EtapaActual | undefined {
  const etapa = servicio.etapas.find((e) => e.estado !== "COMPLETA");
  return etapa ? { etapa, estado: estadoVisibleDeEtapa(etapa, hoy) } : undefined;
}

/** Seis etapas pendientes, sin evidencia, con su fecha plan repartida de forma pareja de `inicio` a `fin`. */
export function etapasIniciales(inicio: FechaISO, fin: FechaISO): EtapaDeServicio[] {
  const dias = Math.max(0, diasEntre(inicio, fin));
  const tramos = ETAPAS_DE_SERVICIO.length - 1;
  return ETAPAS_DE_SERVICIO.map((etapa, i) => ({
    etapa,
    estado: "PENDIENTE",
    fechaPlan: sumarDias(inicio, Math.round((dias * i) / tramos)),
    evidencia: [],
  }));
}

/** La etapa de un servicio; un servicio sin ella es un error de datos. */
export function etapaDeServicio(
  servicio: Pick<ServicioContratado, "etapas" | "folio">,
  etapa: IdEtapaDeServicio,
): EtapaDeServicio {
  const encontrada = servicio.etapas.find((e) => e.etapa === etapa);
  if (!encontrada) {
    throw new Error(`El servicio ${servicio.folio} no tiene la etapa ${etapa}.`);
  }
  return encontrada;
}

/** A qué estado pasa una etapa al avanzarla: pendiente a en curso, y en curso a completa. */
export function siguienteEstadoDeEtapa(estado: EstadoDeEtapa): EstadoDeEtapa {
  return estado === "PENDIENTE" ? "EN_CURSO" : "COMPLETA";
}

/** El texto del botón que avanza una etapa sin completar. */
export const ACCION_DE_AVANCE: Readonly<
  Record<Exclude<EstadoDeEtapa, "COMPLETA">, string>
> = {
  PENDIENTE: "Iniciar",
  EN_CURSO: "Completar",
};

/**
 * Por qué no se puede avanzar una etapa, o `null` si se puede. Las etapas se
 * trabajan en orden: la anterior debe estar completa; «Evidencias» se completa
 * solo con al menos un archivo.
 */
export function errorAlAvanzar(
  servicio: Pick<ServicioContratado, "etapas" | "folio">,
  etapa: IdEtapaDeServicio,
): string | null {
  const actual = etapaDeServicio(servicio, etapa);
  if (actual.estado === "COMPLETA") return "La etapa ya está completa.";
  const indice = ETAPAS_DE_SERVICIO.indexOf(etapa);
  const anterior = indice > 0 ? ETAPAS_DE_SERVICIO[indice - 1] : undefined;
  if (anterior && etapaDeServicio(servicio, anterior).estado !== "COMPLETA") {
    return "Completa antes la etapa anterior.";
  }
  if (
    etapa === "EVIDENCIAS" &&
    actual.estado === "EN_CURSO" &&
    actual.evidencia.length === 0
  ) {
    return "Agrega al menos una evidencia antes de completar la etapa.";
  }
  return null;
}

/**
 * Las zonas de una lista (servicios, sedes o activos), sin repetir y en orden
 * alfabético. La única fuente: `mantenimiento` y `tablero` la importan de aquí.
 */
export function zonasDe(registros: readonly { zona: string }[]): string[] {
  return [...new Set(registros.map((r) => r.zona))].sort((a, b) =>
    a.localeCompare(b, "es"),
  );
}
