import type { TonoChip } from "@/components/shared";
import { normalizarBusqueda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { ETIQUETA_ESTADO_ORDEN, ETIQUETA_TIPO_ORDEN } from "./ordenes";
import type {
  Activo,
  CentroDeMantenimiento,
  EstatusActivo,
  IngresoATaller,
  OrdenDeMantenimiento,
  Sede,
  TipoDeEquipo,
  TipoUbicacion,
  UbicacionActivo,
} from "./tipos";

/*
 * Activos con número de serie: estatus, búsqueda, historial y recall
 * (decisiones 12 y 13).
 */

/** Caracteres mínimos para buscar por serie. */
export const MINIMO_BUSQUEDA = 3;

export const ESTATUS_ACTIVO: readonly EstatusActivo[] = [
  "OPERANDO",
  "DISPONIBLE",
  "EN_TALLER",
  "POR_DIAGNOSTICAR",
  "DIAGNOSTICADO",
];

export const ETIQUETA_ESTATUS_ACTIVO: Readonly<Record<EstatusActivo, string>> = {
  OPERANDO: "Operando",
  DISPONIBLE: "Disponible",
  EN_TALLER: "En taller",
  POR_DIAGNOSTICAR: "Por diagnosticar",
  DIAGNOSTICADO: "Diagnosticado",
};

export const TONO_ESTATUS_ACTIVO: Readonly<Record<EstatusActivo, TonoChip>> = {
  OPERANDO: "azul",
  DISPONIBLE: "verde",
  EN_TALLER: "ambar",
  POR_DIAGNOSTICAR: "rojo",
  DIAGNOSTICADO: "morado",
};

export const ETIQUETA_TIPO_UBICACION: Readonly<Record<TipoUbicacion, string>> = {
  ALMACEN: "Almacén",
  TALLER: "Taller",
  CLIENTE: "Cliente",
  OBRA: "Obra",
};

/** Los estatus de un activo que está en un taller (detenido, sin rentarse). */
export type EstatusEnTaller = Extract<
  EstatusActivo,
  "POR_DIAGNOSTICAR" | "DIAGNOSTICADO" | "EN_TALLER"
>;

export const ESTATUS_EN_TALLER: readonly EstatusEnTaller[] = [
  "POR_DIAGNOSTICAR",
  "DIAGNOSTICADO",
  "EN_TALLER",
];

export function estaEnTaller<A extends Pick<Activo, "estatus">>(
  activo: A,
): activo is A & { estatus: EstatusEnTaller } {
  return ESTATUS_EN_TALLER.some((estatus) => estatus === activo.estatus);
}

/** Pieza de un equipo armable (no un equipo completo). */
export function esComponente(activo: Pick<Activo, "componenteClave">): boolean {
  return activo.componenteClave !== undefined;
}

/** En manos de un cliente o en una obra. */
export function estaFuera(ubicacion: Pick<UbicacionActivo, "tipo">): boolean {
  return ubicacion.tipo === "CLIENTE" || ubicacion.tipo === "OBRA";
}

/** El texto de equipo de una orden sobre un activo: descripción y serie. */
export function etiquetaDeActivo(activo: Pick<Activo, "descripcion" | "serie">): string {
  return `${activo.descripcion} ${activo.serie}`;
}

/** El equipo de una orden: su activo, o el centro si la orden no tiene uno. */
export function equipoDeOrden(
  centro: Pick<CentroDeMantenimiento, "nombre">,
  activo: Pick<Activo, "descripcion" | "serie"> | undefined,
): string {
  return activo ? etiquetaDeActivo(activo) : centro.nombre;
}

/** «Taller · Taller Apodaca», para tablas y avisos. */
export function describirUbicacion(ubicacion: UbicacionActivo): string {
  return `${ETIQUETA_TIPO_UBICACION[ubicacion.tipo]} · ${ubicacion.nombre}`;
}

/**
 * Activos cuya serie contiene el texto, sin distinguir mayúsculas ni acentos.
 * `null` mientras el texto tenga menos de tres caracteres.
 */
export function buscarPorSerie(
  activos: readonly Activo[],
  texto: string,
): Activo[] | null {
  const buscado = normalizarBusqueda(texto.trim());
  if (buscado.length < MINIMO_BUSQUEDA) return null;
  return activos.filter((a) => normalizarBusqueda(a.serie).includes(buscado));
}

/** El registro con ese id; un id que no existe es un error de datos, no un caso de negocio. */
export function porId<T extends { id: string }>(
  lista: readonly T[],
  id: string,
  que: string,
): T {
  const encontrado = lista.find((fila) => fila.id === id);
  if (!encontrado) throw new Error(`${que} desconocido: ${id}`);
  return encontrado;
}

/** La sede de un id. */
export function sedeDe(sedes: readonly Sede[], id: string): Sede {
  return porId(sedes, id, "Sede");
}

/** El tipo de equipo de una clave; una clave que no existe es un error de datos. */
export function tipoDe(tipos: readonly TipoDeEquipo[], clave: string): TipoDeEquipo {
  const tipo = tipos.find((t) => t.clave === clave);
  if (!tipo) throw new Error(`Tipo de equipo desconocido: ${clave}`);
  return tipo;
}

/** La sede de una ubicación de taller o almacén; sin id es un error de datos. */
export function sedeIdDe(ubicacion: UbicacionActivo): string {
  if (estaFuera(ubicacion) || !ubicacion.id) {
    throw new Error(`La ubicación «${ubicacion.nombre}» no es una sede.`);
  }
  return ubicacion.id;
}

/** Un evento del historial de un activo. */
export interface EventoDeActivo {
  id: string;
  fecha: FechaISO;
  titulo: string;
  detalle: string;
  tono: TonoChip;
}

/**
 * Historial unificado de un activo, del más reciente al más antiguo:
 * movimientos de ubicación, ingresos a taller con su diagnóstico y salida, y
 * órdenes de mantenimiento.
 */
export function historialDeActivo(
  activo: Activo,
  ingresos: readonly IngresoATaller[],
  ordenes: readonly OrdenDeMantenimiento[],
  sedes: readonly Sede[],
): EventoDeActivo[] {
  const movimientos = activo.movimientos.map((m, i): EventoDeActivo => ({
    id: `mov-${i}`,
    fecha: m.fecha,
    titulo: `${describirUbicacion(m.de)} → ${describirUbicacion(m.a)}`,
    detalle: m.motivo,
    tono: "neutro",
  }));
  const deTaller = ingresos
    .filter((i) => i.activoId === activo.id)
    .flatMap((ingreso): EventoDeActivo[] => {
      const taller = sedeDe(sedes, ingreso.sedeId).nombre;
      const eventos: EventoDeActivo[] = [
        {
          id: `${ingreso.id}-entrada`,
          fecha: ingreso.fechaEntrada,
          titulo: `Ingresó a ${taller}`,
          detalle: ingreso.motivo,
          tono: "ambar",
        },
      ];
      if (ingreso.diagnostico && ingreso.fechaDiagnostico) {
        eventos.push({
          id: `${ingreso.id}-diagnostico`,
          fecha: ingreso.fechaDiagnostico,
          titulo: "Diagnóstico",
          detalle: ingreso.diagnostico,
          tono: "morado",
        });
      }
      if (ingreso.fechaSalida) {
        eventos.push({
          id: `${ingreso.id}-salida`,
          fecha: ingreso.fechaSalida,
          titulo: `Salió de ${taller}`,
          detalle: "Regresó disponible a un almacén.",
          tono: "verde",
        });
      }
      return eventos;
    });
  const deOrdenes = ordenes
    .filter((o) => o.activoId === activo.id)
    .map((o): EventoDeActivo => ({
      id: o.id,
      fecha: o.fechaFin ?? o.fechaInicio ?? o.fechaProgramada,
      titulo: `${o.folio} · ${ETIQUETA_TIPO_ORDEN[o.tipo]}`,
      detalle: `${o.titulo} (${ETIQUETA_ESTADO_ORDEN[o.estatus]})`,
      tono: "azul",
    }));
  return [...movimientos, ...deTaller, ...deOrdenes].sort((a, b) =>
    b.fecha.localeCompare(a.fecha),
  );
}

/** Filtro de un recall de proveedor; los campos vacíos no filtran. */
export interface FiltroRecall {
  proveedorId?: string;
  compraDesde?: FechaISO;
  compraHasta?: FechaISO;
  prefijoSerie?: string;
}

/** `true` si el filtro no tiene ningún criterio: un recall así no afecta a nada. */
export function filtroRecallVacio(filtro: FiltroRecall): boolean {
  return (
    !filtro.proveedorId &&
    !filtro.compraDesde &&
    !filtro.compraHasta &&
    !filtro.prefijoSerie?.trim()
  );
}

/** Activos que cumplen todos los criterios del recall; sin criterios, ninguno. */
export function activosDelRecall(
  activos: readonly Activo[],
  filtro: FiltroRecall,
): Activo[] {
  if (filtroRecallVacio(filtro)) return [];
  const prefijo = normalizarBusqueda(filtro.prefijoSerie?.trim() ?? "");
  return activos.filter(
    (a) =>
      (!filtro.proveedorId || a.proveedorId === filtro.proveedorId) &&
      (!filtro.compraDesde || a.fechaCompra >= filtro.compraDesde) &&
      (!filtro.compraHasta || a.fechaCompra <= filtro.compraHasta) &&
      (!prefijo || normalizarBusqueda(a.serie).startsWith(prefijo)),
  );
}

export interface RepartoRecall {
  /** Una entrada por sede (taller o almacén) con afectados: cada una recibe un aviso. */
  porSede: { sede: Sede; activos: Activo[] }[];
  /** Afectados en un cliente o una obra: se listan sin aviso. */
  sinAviso: Activo[];
}

/** Reparte los afectados de un recall entre las sedes donde están. */
export function repartirRecall(
  afectados: readonly Activo[],
  sedes: readonly Sede[],
): RepartoRecall {
  const porSede = new Map<string, { sede: Sede; activos: Activo[] }>();
  const sinAviso: Activo[] = [];
  for (const activo of afectados) {
    if (estaFuera(activo.ubicacion)) {
      sinAviso.push(activo);
      continue;
    }
    const sede = sedeDe(sedes, sedeIdDe(activo.ubicacion));
    const grupo = porSede.get(sede.id) ?? { sede, activos: [] };
    grupo.activos.push(activo);
    porSede.set(sede.id, grupo);
  }
  return { porSede: [...porSede.values()], sinAviso };
}

/** Cuerpo del WhatsApp que avisa a una sede de las series que le tocan. */
export function cuerpoDeAvisoRecall(
  titulo: string,
  sede: Pick<Sede, "nombre" | "responsable">,
  series: readonly string[],
): string {
  return (
    `Hola ${sede.responsable}: recall «${titulo}». En ${sede.nombre} hay ` +
    `${series.length} ${series.length === 1 ? "equipo afectado" : "equipos afectados"}: ` +
    `${series.join(", ")}. Apártalos y no los rentes hasta nuevo aviso.`
  );
}
