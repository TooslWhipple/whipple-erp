import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { formatNumero, normalizarBusqueda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { estaCerrado, estadoVisibleDeEtapa, etapaActual } from "./servicios";
import type {
  IdEtapaDeServicio,
  LineaDeServicio,
  PartidaDeServicio,
  ServicioContratado,
  TipoDeServicio,
} from "./tipos";

/*
 * Indicadores del expediente y de servicios activos (decisiones 4 y 5 del
 * sub-plan 16). Fill rate = surtido ÷ requerido; pendiente = requerido −
 * surtido; respaldo = etapas con evidencia ÷ seis; focos = etapas en atención
 * más partidas con pendiente. Diseño propio, por validar con Allan.
 */

export interface ResumenDeAbasto {
  requerido: number;
  surtido: number;
  pendiente: number;
  /** Fracción de 0 a 1; `null` si no hay nada requerido. */
  fillRate: number | null;
}

function abastoDePartidas(partidas: readonly PartidaDeServicio[]): ResumenDeAbasto {
  const requerido = sumar(partidas.map((p) => p.requerido));
  const surtido = sumar(partidas.map((p) => p.surtido));
  return {
    requerido,
    surtido,
    pendiente: redondearCentavos(requerido - surtido),
    fillRate: requerido > 0 ? surtido / requerido : null,
  };
}

/** Lo que pide la partida y aún no se surte. */
export function pendienteDePartida(
  partida: Pick<PartidaDeServicio, "requerido" | "surtido">,
): number {
  return redondearCentavos(partida.requerido - partida.surtido);
}

/**
 * Por qué no vale un surtido, o `null` si vale: entre cero y lo requerido y,
 * si la partida pide piezas enteras, también entero.
 */
export function errorDeSurtido(
  partida: Pick<PartidaDeServicio, "requerido">,
  surtido: number,
): string | null {
  if (!Number.isFinite(surtido) || surtido < 0) {
    return "Escribe un surtido de cero o más.";
  }
  if (surtido > partida.requerido) {
    return `El surtido no puede pasar de lo requerido (${formatNumero(partida.requerido)}).`;
  }
  if (Number.isInteger(partida.requerido) && !Number.isInteger(surtido)) {
    return "Esta partida se surte en piezas enteras.";
  }
  return null;
}

/** Abasto de un solo servicio. */
export function abastoDeServicio(
  servicio: Pick<ServicioContratado, "partidas">,
): ResumenDeAbasto {
  return abastoDePartidas(servicio.partidas);
}

/** Abasto de varios servicios: la suma de sus partidas. */
export function resumenDeAbasto(
  servicios: readonly Pick<ServicioContratado, "partidas">[],
): ResumenDeAbasto {
  return abastoDePartidas(servicios.flatMap((s) => s.partidas));
}

/** Fracción de etapas con al menos un archivo de evidencia, sobre seis por servicio; `null` sin servicios. */
export function respaldoDe(
  servicios: readonly Pick<ServicioContratado, "etapas">[],
): number | null {
  const etapas = servicios.flatMap((s) => s.etapas);
  if (etapas.length === 0) return null;
  return etapas.filter((e) => e.evidencia.length > 0).length / etapas.length;
}

/** Etapas en atención más partidas con pendiente. */
export function focosDe(
  servicio: Pick<ServicioContratado, "etapas" | "partidas">,
  hoy: FechaISO,
): number {
  const enAtencion = servicio.etapas.filter(
    (e) => estadoVisibleDeEtapa(e, hoy) === "ATENCION",
  ).length;
  const conPendiente = servicio.partidas.filter((p) => pendienteDePartida(p) > 0).length;
  return enAtencion + conPendiente;
}

export interface IndicadoresDeServicios {
  /** Arrendamientos vigentes. */
  arrendamientos: number;
  /** Proyectos bajo contrato activos. */
  proyectos: number;
  /** Servicios bajo contrato en curso. */
  servicios: number;
  /** Servicios activos con al menos un foco. */
  conFocos: number;
}

/** Los cuatro indicadores de servicios activos, sobre los que no están cerrados. */
export function indicadoresDeServicios(
  servicios: readonly ServicioContratado[],
  hoy: FechaISO,
): IndicadoresDeServicios {
  const activos = servicios.filter((s) => !estaCerrado(s));
  const deTipo = (tipo: TipoDeServicio) => activos.filter((s) => s.tipo === tipo).length;
  return {
    arrendamientos: deTipo("ARRENDAMIENTO"),
    proyectos: deTipo("PROYECTO_BAJO_CONTRATO"),
    servicios: deTipo("SERVICIO_BAJO_CONTRATO"),
    conFocos: activos.filter((s) => focosDe(s, hoy) > 0).length,
  };
}

export interface FiltroDeServicios {
  linea?: LineaDeServicio;
  zona?: string;
  tipo?: TipoDeServicio;
  incluirCerrados: boolean;
  /** Folio o nombre, sin distinguir mayúsculas ni acentos. */
  busqueda: string;
}

/** Sin filtros: solo los activos. */
export const FILTRO_DE_SERVICIOS_INICIAL: FiltroDeServicios = {
  incluirCerrados: false,
  busqueda: "",
};

/** Si el filtro trae algo distinto del inicial. */
export function hayFiltrosDeServicios(filtro: FiltroDeServicios): boolean {
  return (
    filtro.linea !== undefined ||
    filtro.zona !== undefined ||
    filtro.tipo !== undefined ||
    filtro.incluirCerrados ||
    filtro.busqueda.trim() !== ""
  );
}

/** Cuándo vence lo que sigue de un servicio: la fecha plan de su etapa actual; el fin si está cerrado. */
function proximaFecha(servicio: ServicioContratado, hoy: FechaISO): FechaISO {
  return etapaActual(servicio, hoy)?.etapa.fechaPlan ?? servicio.fin;
}

/**
 * Los servicios que deja el filtro (por omisión, solo los activos): primero
 * los que tienen focos y, dentro de cada grupo, por la fecha plan más
 * próxima de su etapa actual.
 */
export function filtrarServicios(
  servicios: readonly ServicioContratado[],
  filtro: FiltroDeServicios,
  hoy: FechaISO,
): ServicioContratado[] {
  const buscado = normalizarBusqueda(filtro.busqueda.trim());
  return servicios
    .filter(
      (s) =>
        (filtro.incluirCerrados || !estaCerrado(s)) &&
        (!filtro.linea || s.linea === filtro.linea) &&
        (!filtro.zona || s.zona === filtro.zona) &&
        (!filtro.tipo || s.tipo === filtro.tipo) &&
        (buscado === "" ||
          normalizarBusqueda(`${s.folio} ${s.nombre}`).includes(buscado)),
    )
    .map((servicio) => ({
      servicio,
      conFocos: focosDe(servicio, hoy) > 0,
      fecha: proximaFecha(servicio, hoy),
    }))
    .sort(
      (a, b) =>
        Number(b.conFocos) - Number(a.conFocos) ||
        a.fecha.localeCompare(b.fecha) ||
        a.servicio.folio.localeCompare(b.servicio.folio),
    )
    .map((fila) => fila.servicio);
}

export type ClaveDeEnlace = "EXPEDIENTE" | "EQUIPOS" | "TALLER" | "PEDIDOS";

export interface EnlaceDeServicio {
  clave: ClaveDeEnlace;
  etiqueta: string;
  ruta: string;
}

/** La ruta del expediente de un servicio. */
export function rutaDeExpediente(servicioId: string): string {
  return `/proyectos/expedientes?id=${encodeURIComponent(servicioId)}`;
}

/**
 * Los cuatro atajos de un servicio (decisión 5). La pantalla muestra solo los
 * que el rol puede abrir: el permiso de cada uno es el de la pantalla de su ruta.
 */
export function enlacesDeServicio(
  servicio: Pick<ServicioContratado, "id">,
): EnlaceDeServicio[] {
  return [
    { clave: "EXPEDIENTE", etiqueta: "Expediente", ruta: rutaDeExpediente(servicio.id) },
    { clave: "EQUIPOS", etiqueta: "Equipos", ruta: "/mantenimiento/activos" },
    { clave: "TALLER", etiqueta: "Taller", ruta: "/mantenimiento/talleres" },
    { clave: "PEDIDOS", etiqueta: "Pedidos", ruta: "/compras/pedidos" },
  ];
}

/**
 * El módulo de origen de cada etapa (decisión 13). «Evidencias» no lleva
 * enlace: se captura en la propia ficha.
 */
export function enlaceDeEtapa(
  servicio: Pick<ServicioContratado, "proyectoId">,
  etapa: IdEtapaDeServicio,
): Omit<EnlaceDeServicio, "clave"> | undefined {
  switch (etapa) {
    case "CONTRATO":
      return servicio.proyectoId
        ? { etiqueta: "Ver proyecto", ruta: `/proyectos/${servicio.proyectoId}` }
        : { etiqueta: "Ver proyectos", ruta: "/proyectos" };
    case "ORDEN":
      return { etiqueta: "Ver órdenes", ruta: "/mantenimiento/ordenes" };
    case "SITIO":
      return { etiqueta: "Ver activos", ruta: "/mantenimiento/activos" };
    case "INSTALACION":
      return { etiqueta: "Ver talleres", ruta: "/mantenimiento/talleres" };
    case "DEVOLUCION":
      return {
        etiqueta: "Ver equipos en renta",
        ruta: "/mantenimiento/equipos-en-renta",
      };
    case "EVIDENCIAS":
      return undefined;
  }
}
