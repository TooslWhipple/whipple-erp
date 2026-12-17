import type { EventoTimeline, TonoChip } from "@/components/shared";

import type { EstadoDeServicio, ServicioDeRecoleccion } from "./tipos";

/*
 * Ciclo de trazabilidad de un servicio (decisiones 5 y 20): solo avanza al
 * siguiente estado, uno a la vez, y se cancela solo antes de que el camión
 * salga a recogerlo.
 */

/** El ciclo, en orden, sin `CANCELADO`. */
const CICLO: readonly EstadoDeServicio[] = [
  "PENDIENTE",
  "ASIGNADO",
  "EN_CAMINO",
  "RECOLECTADO",
  "EN_ALMACEN",
  "SALIO_DE_ALMACEN",
  "EN_PLANTA",
];

/** Todos los estados en el orden del ciclo, `CANCELADO` al final. */
export const ESTADOS_DE_SERVICIO: readonly EstadoDeServicio[] = [...CICLO, "CANCELADO"];

/** Los hitos de la línea de tiempo: de `RECOLECTADO` a `EN_PLANTA`. */
export const HITOS_DE_TRAZABILIDAD: readonly EstadoDeServicio[] = CICLO.slice(
  CICLO.indexOf("RECOLECTADO"),
);

/** Desde dónde se puede cancelar: con el camión en camino ya no. */
const CANCELABLES: readonly EstadoDeServicio[] = ["PENDIENTE", "ASIGNADO"];

export const ETIQUETA_ESTADO_SERVICIO: Readonly<Record<EstadoDeServicio, string>> = {
  PENDIENTE: "Pendiente",
  ASIGNADO: "Asignado a ruta",
  EN_CAMINO: "En camino",
  RECOLECTADO: "Recolectado",
  EN_ALMACEN: "Entró a almacén",
  SALIO_DE_ALMACEN: "Salió de almacén",
  EN_PLANTA: "Llegó a planta tratadora",
  CANCELADO: "Cancelado",
};

export const TONO_ESTADO_SERVICIO: Readonly<Record<EstadoDeServicio, TonoChip>> = {
  PENDIENTE: "neutro",
  ASIGNADO: "azul",
  EN_CAMINO: "morado",
  RECOLECTADO: "ambar",
  EN_ALMACEN: "ambar",
  SALIO_DE_ALMACEN: "ambar",
  EN_PLANTA: "verde",
  CANCELADO: "rojo",
};

/** El siguiente estado del ciclo; `undefined` en `EN_PLANTA` y en `CANCELADO`. */
export function siguienteEstado(estado: EstadoDeServicio): EstadoDeServicio | undefined {
  const indice = CICLO.indexOf(estado);
  return indice < 0 ? undefined : CICLO[indice + 1];
}

/** Solo al siguiente del ciclo, o a `CANCELADO` desde `PENDIENTE` o `ASIGNADO`. */
export function transicionValida(
  desde: EstadoDeServicio,
  hacia: EstadoDeServicio,
): boolean {
  if (hacia === "CANCELADO") return CANCELABLES.includes(desde);
  return siguienteEstado(desde) === hacia;
}

/** Si el servicio se puede cancelar en su estado actual. */
export function esCancelable(estado: EstadoDeServicio): boolean {
  return transicionValida(estado, "CANCELADO");
}

/**
 * Los hitos alcanzados como eventos de la línea de tiempo, del más antiguo al
 * más reciente: la fecha sin hora y, en el detalle, el folio y la hora.
 */
export function eventosDeTrazabilidad(servicio: ServicioDeRecoleccion): EventoTimeline[] {
  return [...servicio.hitos]
    .sort((a, b) => a.momento.localeCompare(b.momento))
    .map((hito) => ({
      id: `${servicio.id}-${hito.estado}`,
      titulo: ETIQUETA_ESTADO_SERVICIO[hito.estado],
      fecha: hito.momento.slice(0, 10),
      detalle: `${servicio.folio} · ${hito.momento.slice(11, 16)}`,
      tono: TONO_ESTADO_SERVICIO[hito.estado],
    }));
}

/** Activo: asignado a una ruta o con el camión en camino. */
export function estaActivo(servicio: Pick<ServicioDeRecoleccion, "estado">): boolean {
  return servicio.estado === "ASIGNADO" || servicio.estado === "EN_CAMINO";
}

/** Avance del servicio en el ciclo, de 0 (pendiente) a 1 (en planta); cancelado, 0. */
export function avanceDelServicio(estado: EstadoDeServicio): number {
  const indice = CICLO.indexOf(estado);
  return indice < 0 ? 0 : indice / (CICLO.length - 1);
}
