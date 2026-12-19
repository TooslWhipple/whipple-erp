import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import {
  ETIQUETA_ESTADO_SERVICIO,
  HITOS_DE_TRAZABILIDAD,
  siguienteEstado,
  transicionValida,
} from "../dominio/trazabilidad";
import {
  PREFIJO_FOLIO_RECOLECCION,
  type EstadoDeServicio,
  type IdResiduo,
  type PartidaDeResiduo,
  type ServicioDeRecoleccion,
} from "../dominio/tipos";
import { repoServiciosDeRecoleccion } from "./repositorios";

/*
 * Ciclo de vida de un servicio de recolección (Contrato del sub-plan 11c,
 * paso 6). Cada cambio de estado pasa por `transicionValida`; qué ruta vale
 * para asignar lo decide `datos/rutas.ts`. Los servicios no revisan permisos:
 * quién opera lo decide la pantalla, como en mantenimiento y en logística.
 */

const MENSAJE_SIN_SUCURSAL = "Selecciona una sucursal para operar.";

/** Lo que se captura al programar un servicio. */
export interface EntradaDeServicio {
  clienteId: string;
  fecha: FechaISO;
  tiposDeResiduo: readonly IdResiduo[];
  notas?: string;
}

/** El servicio de la sucursal activa, para cambiarlo; lanza si no hay sucursal o no existe. */
export async function servicioParaEscribir(
  servicioId: string,
): Promise<ServicioDeRecoleccion> {
  if (contextoDatos().sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
  const servicio = await repoServiciosDeRecoleccion.obtener(servicioId);
  if (!servicio) {
    throw new ErrorDeNegocio(
      "No se encontró el servicio. Puede que alguien lo haya eliminado.",
    );
  }
  return servicio;
}

/** Lanza si el ciclo no admite pasar del estado del servicio a `hacia`. */
function exigirTransicion(
  servicio: ServicioDeRecoleccion,
  hacia: EstadoDeServicio,
): void {
  if (!transicionValida(servicio.estado, hacia)) {
    throw new ErrorDeNegocio(
      `Un servicio «${ETIQUETA_ESTADO_SERVICIO[servicio.estado]}» no puede pasar a «${ETIQUETA_ESTADO_SERVICIO[hacia]}».`,
    );
  }
}

/** Crea un servicio pendiente con folio REC-AAAA-NNNN. */
export async function programarServicio(
  entrada: EntradaDeServicio,
): Promise<ServicioDeRecoleccion> {
  const { sucursalActivaId, hoy } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
  if (!entrada.clienteId) {
    throw new ErrorDeNegocio("Elige al cliente generador.");
  }
  const tipos = [...new Set(entrada.tiposDeResiduo)];
  if (tipos.length === 0) {
    throw new ErrorDeNegocio("Elige al menos un tipo de residuo.");
  }
  if (entrada.fecha < hoy) {
    throw new ErrorDeNegocio("La fecha del servicio no puede ser anterior a hoy.");
  }
  const todos = await repoServiciosDeRecoleccion.listarTodas();
  const notas = entrada.notas?.trim();
  return repoServiciosDeRecoleccion.crear({
    folio: siguienteFolio(
      PREFIJO_FOLIO_RECOLECCION,
      todos.map((s) => s.folio),
      anioDe(entrada.fecha),
    ),
    clienteId: entrada.clienteId,
    fecha: entrada.fecha,
    tiposDeResiduo: tipos,
    partidas: [],
    estado: "PENDIENTE",
    hitos: [],
    ...(notas ? { notas } : {}),
  });
}

/**
 * Asigna el servicio a una ruta: desde `PENDIENTE` lo deja `ASIGNADO`, y uno
 * `ASIGNADO` cambia de ruta (reasignar no es una transición de estado).
 */
export async function asignarARuta(
  servicioId: string,
  rutaId: string,
): Promise<ServicioDeRecoleccion> {
  const servicio = await servicioParaEscribir(servicioId);
  if (servicio.estado !== "ASIGNADO") {
    exigirTransicion(servicio, "ASIGNADO");
  }
  return repoServiciosDeRecoleccion.actualizar(servicio.id, {
    estado: "ASIGNADO",
    rutaId,
  });
}

/** El camión sale por el servicio: solo desde `ASIGNADO`, con ruta y con la ruta abierta. */
export async function iniciarRecoleccion(
  servicioId: string,
  rutaAbierta: boolean,
): Promise<ServicioDeRecoleccion> {
  const servicio = await servicioParaEscribir(servicioId);
  exigirTransicion(servicio, "EN_CAMINO");
  if (!servicio.rutaId) {
    throw new ErrorDeNegocio("Asigna el servicio a una ruta antes de iniciar.");
  }
  if (!rutaAbierta) {
    throw new ErrorDeNegocio(
      "La ruta del servicio ya no está programada ni en curso: reasígnalo a una ruta abierta.",
    );
  }
  return repoServiciosDeRecoleccion.actualizar(servicio.id, { estado: "EN_CAMINO" });
}

/**
 * Registra los kilos pesados al recolectar: solo desde `EN_CAMINO`, solo de
 * los tipos programados y con kilos mayores que cero en al menos uno. Las
 * partidas en cero no se guardan.
 */
export async function registrarRecoleccion(
  servicioId: string,
  partidas: readonly PartidaDeResiduo[],
): Promise<ServicioDeRecoleccion> {
  const servicio = await servicioParaEscribir(servicioId);
  exigirTransicion(servicio, "RECOLECTADO");
  if (partidas.some((p) => !servicio.tiposDeResiduo.includes(p.tipo))) {
    throw new ErrorDeNegocio("Solo se pesan los tipos de residuo programados.");
  }
  if (new Set(partidas.map((p) => p.tipo)).size !== partidas.length) {
    throw new ErrorDeNegocio("Cada tipo de residuo se pesa una sola vez.");
  }
  if (partidas.some((p) => !Number.isFinite(p.kg) || p.kg < 0)) {
    throw new ErrorDeNegocio("Los kilos no pueden ser negativos.");
  }
  const pesadas = partidas
    .filter((p) => p.kg > 0)
    .map((p) => ({ tipo: p.tipo, kg: p.kg }));
  if (pesadas.length === 0) {
    throw new ErrorDeNegocio("Captura los kilos de al menos un tipo de residuo.");
  }
  return repoServiciosDeRecoleccion.actualizar(servicio.id, {
    estado: "RECOLECTADO",
    partidas: pesadas,
    hitos: [...servicio.hitos, { estado: "RECOLECTADO", momento: contextoDatos().ahora }],
  });
}

/** Avanza la trazabilidad un estado, de `RECOLECTADO` a `EN_PLANTA`, con su hito. */
export async function avanzarServicio(
  servicioId: string,
): Promise<ServicioDeRecoleccion> {
  const servicio = await servicioParaEscribir(servicioId);
  const siguiente = siguienteEstado(servicio.estado);
  if (!HITOS_DE_TRAZABILIDAD.includes(servicio.estado) || siguiente === undefined) {
    throw new ErrorDeNegocio(
      `Un servicio «${ETIQUETA_ESTADO_SERVICIO[servicio.estado]}» no avanza en la trazabilidad.`,
    );
  }
  return repoServiciosDeRecoleccion.actualizar(servicio.id, {
    estado: siguiente,
    hitos: [...servicio.hitos, { estado: siguiente, momento: contextoDatos().ahora }],
  });
}

/** Cancela un servicio pendiente o asignado; exige motivo. */
export async function cancelarServicio(
  servicioId: string,
  motivo: string,
): Promise<ServicioDeRecoleccion> {
  const motivoLimpio = motivo.trim();
  if (!motivoLimpio) {
    throw new ErrorDeNegocio("Escribe el motivo de la cancelación.");
  }
  const servicio = await servicioParaEscribir(servicioId);
  exigirTransicion(servicio, "CANCELADO");
  return repoServiciosDeRecoleccion.actualizar(servicio.id, {
    estado: "CANCELADO",
    motivoDeCancelacion: motivoLimpio,
  });
}
