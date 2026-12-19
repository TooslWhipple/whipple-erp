import type { TonoChip } from "@/components/shared";
import type { FacturaSat } from "@/modulos/finanzas";
import type { CategoriaFoto } from "@/nucleo/archivos";
import { lunesDeSemana, sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type {
  CategoriaMantenimiento,
  EstadoVisibleOrden,
  EstatusOrden,
  OrdenDeMantenimiento,
  TipoOrden,
} from "./tipos";

/*
 * Reglas puras de las órdenes de mantenimiento: flujo, estado visible,
 * requisitos de cada paso, facturas ligables e indicadores de la pantalla.
 */

/** Prefijo del folio `OM-AAAA-NNNN`. */
export const PREFIJO_FOLIO_ORDEN = "OM";

export const TIPOS_ORDEN: readonly TipoOrden[] = [
  "PREVENTIVO",
  "CORRECTIVO",
  "INSPECCION",
];

export const ETIQUETA_TIPO_ORDEN: Readonly<Record<TipoOrden, string>> = {
  PREVENTIVO: "Preventivo",
  CORRECTIVO: "Correctivo",
  INSPECCION: "Inspección",
};

export const CATEGORIAS: readonly CategoriaMantenimiento[] = [
  "MECANICA",
  "ELECTRICA",
  "HIDRAULICA",
  "PINTURA",
  "IMPERMEABILIZACION",
  "PLOMERIA",
  "CLIMA",
  "LIMPIEZA",
];

export const ETIQUETA_CATEGORIA: Readonly<Record<CategoriaMantenimiento, string>> = {
  MECANICA: "Mecánica",
  ELECTRICA: "Eléctrica",
  HIDRAULICA: "Hidráulica",
  PINTURA: "Pintura",
  IMPERMEABILIZACION: "Impermeabilización",
  PLOMERIA: "Plomería",
  CLIMA: "Clima",
  LIMPIEZA: "Limpieza",
};

/**
 * Fotos del catálogo para la evidencia sembrada (decisión 4): mecánica,
 * eléctrica e hidráulica comparten la categoría eléctrica.
 */
export const CATEGORIA_FOTO: Readonly<Record<CategoriaMantenimiento, CategoriaFoto>> = {
  MECANICA: "mantenimiento-electrico",
  ELECTRICA: "mantenimiento-electrico",
  HIDRAULICA: "mantenimiento-electrico",
  PINTURA: "mantenimiento-pintura",
  IMPERMEABILIZACION: "mantenimiento-impermeabilizacion",
  PLOMERIA: "mantenimiento-plomeria",
  CLIMA: "mantenimiento-clima",
  LIMPIEZA: "mantenimiento-limpieza",
};

/** Estados visibles en el orden del flujo. */
export const ESTADOS_VISIBLES: readonly EstadoVisibleOrden[] = [
  "PROGRAMADA",
  "VENCIDA",
  "EN_PROCESO",
  "FINALIZADA",
  "CANCELADA",
];

/** Con los nombres de la referencia (decisión 3). */
export const ETIQUETA_ESTADO_ORDEN: Readonly<Record<EstadoVisibleOrden, string>> = {
  PROGRAMADA: "Programada",
  VENCIDA: "Vencida",
  EN_PROCESO: "En taller",
  FINALIZADA: "Lista",
  CANCELADA: "Cancelada",
};

export const TONO_ESTADO_ORDEN: Readonly<Record<EstadoVisibleOrden, TonoChip>> = {
  PROGRAMADA: "azul",
  VENCIDA: "rojo",
  EN_PROCESO: "ambar",
  FINALIZADA: "verde",
  CANCELADA: "neutro",
};

export const TRANSICIONES_ORDEN: Readonly<Record<EstatusOrden, readonly EstatusOrden[]>> =
  {
    PROGRAMADA: ["EN_PROCESO", "CANCELADA"],
    EN_PROCESO: ["FINALIZADA", "CANCELADA"],
    FINALIZADA: [],
    CANCELADA: [],
  };

export function puedeTransicionar(actual: EstatusOrden, destino: EstatusOrden): boolean {
  return TRANSICIONES_ORDEN[actual].includes(destino);
}

/** Programada o en proceso. */
export function estaAbierta(orden: Pick<OrdenDeMantenimiento, "estatus">): boolean {
  return orden.estatus === "PROGRAMADA" || orden.estatus === "EN_PROCESO";
}

/** El estatus guardado, o `VENCIDA` si está programada con fecha anterior a hoy. */
export function estadoVisible(
  orden: Pick<OrdenDeMantenimiento, "estatus" | "fechaProgramada">,
  hoy: FechaISO,
): EstadoVisibleOrden {
  return orden.estatus === "PROGRAMADA" && orden.fechaProgramada < hoy
    ? "VENCIDA"
    : orden.estatus;
}

/** Lo que cambia una transición: estatus, fechas y costo real. */
export type CambiosDeTransicion = Pick<OrdenDeMantenimiento, "estatus"> &
  Partial<Pick<OrdenDeMantenimiento, "fechaInicio" | "fechaFin" | "costoReal">>;

/**
 * Por qué no procede la transición, o `null` si procede. El bloqueo por
 * sobregiro al iniciar lo decide `accionAlIniciar`; finalizar exige al menos
 * una foto de después y el costo real (decisión 7).
 */
export function errorDeTransicion(
  orden: Pick<OrdenDeMantenimiento, "estatus" | "evidenciaDespues">,
  destino: EstatusOrden,
  costoReal?: number,
): string | null {
  if (!puedeTransicionar(orden.estatus, destino)) {
    return `Una orden ${ETIQUETA_ESTADO_ORDEN[orden.estatus].toLowerCase()} no puede pasar a ${ETIQUETA_ESTADO_ORDEN[destino].toLowerCase()}.`;
  }
  if (destino !== "FINALIZADA") return null;
  if (orden.evidenciaDespues.length === 0) {
    return "Agrega al menos una foto de después para finalizar la orden.";
  }
  if (costoReal === undefined || !Number.isFinite(costoReal) || costoReal < 0) {
    return "Captura el costo real para finalizar la orden.";
  }
  return null;
}

/** Los cambios de una transición válida (revísala antes con `errorDeTransicion`). */
export function aplicarTransicion(
  orden: Pick<OrdenDeMantenimiento, "fechaInicio">,
  destino: EstatusOrden,
  datos: { hoy: FechaISO; costoReal?: number },
): CambiosDeTransicion {
  if (destino === "EN_PROCESO") return { estatus: destino, fechaInicio: datos.hoy };
  if (destino === "FINALIZADA") {
    return {
      estatus: destino,
      fechaInicio: orden.fechaInicio ?? datos.hoy,
      fechaFin: datos.hoy,
      costoReal: datos.costoReal,
    };
  }
  return { estatus: destino };
}

/** Facturas recibidas, no descartadas y sin ligar a otra orden; la de `ordenId` sí se conserva. */
export function facturasLigables(
  facturas: readonly FacturaSat[],
  ordenes: readonly Pick<OrdenDeMantenimiento, "id" | "facturaSatId">[],
  ordenId?: string,
): FacturaSat[] {
  const ligadas = new Set(
    ordenes.filter((o) => o.id !== ordenId).flatMap((o) => o.facturaSatId ?? []),
  );
  return facturas.filter(
    (f) => f.tipo === "RECIBIDA" && f.estado !== "DESCARTADA" && !ligadas.has(f.id),
  );
}

/** Por qué una factura no se puede ligar a la orden, o `null` si se puede. */
export function errorDeLiga(
  orden: Pick<OrdenDeMantenimiento, "id" | "estatus">,
  factura: FacturaSat | undefined,
  ordenes: readonly Pick<OrdenDeMantenimiento, "id" | "facturaSatId">[],
): string | null {
  if (orden.estatus !== "FINALIZADA")
    return "Solo se liga una factura a una orden lista.";
  if (!factura) return "No se encontró la factura en el Buzón SAT.";
  return facturasLigables([factura], ordenes, orden.id).length === 1
    ? null
    : "La factura no es una recibida vigente o ya está ligada a otra orden.";
}

type OrdenDeIndicador = Pick<
  OrdenDeMantenimiento,
  "activoId" | "estatus" | "tipo" | "fechaProgramada"
>;

/** «Equipos en taller»: activos distintos con una orden en proceso. */
export function equiposEnTaller(ordenes: readonly OrdenDeIndicador[]): number {
  return new Set(
    ordenes.filter((o) => o.estatus === "EN_PROCESO").flatMap((o) => o.activoId ?? []),
  ).size;
}

/** «Preventivos de la semana»: preventivas no canceladas del lunes de esta semana al domingo. */
export function preventivosDeLaSemana(
  ordenes: readonly OrdenDeIndicador[],
  hoy: FechaISO,
): number {
  const lunes = lunesDeSemana(hoy);
  const domingo = sumarDias(lunes, 6);
  return ordenes.filter(
    (o) =>
      o.tipo === "PREVENTIVO" &&
      o.estatus !== "CANCELADA" &&
      o.fechaProgramada >= lunes &&
      o.fechaProgramada <= domingo,
  ).length;
}

/** «Vencidos»: órdenes con estado visible VENCIDA. */
export function ordenesVencidas(
  ordenes: readonly OrdenDeIndicador[],
  hoy: FechaISO,
): number {
  return ordenes.filter((o) => estadoVisible(o, hoy) === "VENCIDA").length;
}

/** Siguiente servicio preventivo por horas de uso de un activo (decisión 10). */
export interface ServicioPorHoras {
  /** Horas de uso a las que toca el siguiente servicio. */
  siguiente: number;
  /** Horas que faltan; cero o menos es «vencido». */
  faltan: number;
  vencido: boolean;
}

/**
 * Siguiente = la mayor `horasObjetivo` de sus preventivas no canceladas más el
 * intervalo de su tipo (o el intervalo solo, si no hay ninguna). `null` si el
 * activo no tiene horas capturadas o su tipo no tiene intervalo.
 */
export function servicioPorHoras(
  activo: { id: string; horasDeUso?: number },
  intervaloHoras: number | undefined,
  ordenes: readonly Pick<
    OrdenDeMantenimiento,
    "activoId" | "tipo" | "estatus" | "horasObjetivo"
  >[],
): ServicioPorHoras | null {
  if (activo.horasDeUso === undefined || intervaloHoras === undefined) return null;
  const ultimo = ordenes
    .flatMap((o) =>
      o.activoId === activo.id && o.tipo === "PREVENTIVO" && o.estatus !== "CANCELADA"
        ? (o.horasObjetivo ?? [])
        : [],
    )
    .reduce((mayor, horas) => Math.max(mayor, horas), 0);
  const siguiente = ultimo + intervaloHoras;
  const faltan = siguiente - activo.horasDeUso;
  return { siguiente, faltan, vencido: faltan <= 0 };
}
