import type { ArchivoAdjunto } from "@/nucleo/archivos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { errorDeSurtido } from "../dominio/expedientes";
import {
  PREFIJO_FOLIO_SERVICIO,
  errorAlAvanzar,
  etapaDeServicio,
  etapasIniciales,
  siguienteEstadoDeEtapa,
} from "../dominio/servicios";
import type {
  EtapaDeServicio,
  IdEtapaDeServicio,
  ServicioContratado,
} from "../dominio/tipos";
import { esquemaServicio, type EntradaServicio } from "./esquemas";
import { repoServicios } from "./repositorio";

/*
 * Escrituras de servicios (paso 7 del sub-plan 16). No consultan permisos:
 * los aplican las pantallas. Con «Todas las sucursales» el repositorio no
 * deja escribir (decisión 17).
 */

async function servicioDe(id: string): Promise<ServicioContratado> {
  const servicio = await repoServicios.obtener(id);
  if (!servicio) {
    throw new ErrorDeNegocio(
      "No se encontró el servicio. Puede que sea de otra sucursal.",
    );
  }
  return servicio;
}

/** Las etapas del servicio con `cambio` aplicado a una de ellas. */
function conEtapa(
  servicio: ServicioContratado,
  etapa: IdEtapaDeServicio,
  cambio: (actual: EtapaDeServicio) => EtapaDeServicio,
): EtapaDeServicio[] {
  return servicio.etapas.map((e) => (e.etapa === etapa ? cambio(e) : e));
}

/** Alta con folio `SRV-AAAA-NNNN` consecutivo, en la sucursal activa, con sus seis etapas pendientes. */
export async function crearServicio(
  entrada: EntradaServicio,
): Promise<ServicioContratado> {
  const validada = esquemaServicio.safeParse(entrada);
  if (!validada.success) {
    throw new ErrorDeNegocio(validada.error.issues[0].message);
  }
  const datos = validada.data;
  const { hoy } = contextoDatos();
  const folios = (await repoServicios.listarTodas()).map((s) => s.folio);
  return repoServicios.crear({
    ...datos,
    folio: siguienteFolio(PREFIJO_FOLIO_SERVICIO, folios, anioDe(hoy)),
    partidas: datos.partidas.map((partida, i) => ({
      id: `par-${i + 1}`,
      descripcion: partida.descripcion,
      requerido: partida.requerido,
      surtido: 0,
    })),
    etapas: etapasIniciales(datos.inicio, datos.fin),
  });
}

/**
 * Avanza una etapa: de pendiente a en curso, y de en curso a completa con la
 * fecha de hoy. La nota, si se escribe, queda en la etapa.
 */
export async function avanzarEtapa(
  id: string,
  etapa: IdEtapaDeServicio,
  nota?: string,
): Promise<ServicioContratado> {
  const servicio = await servicioDe(id);
  const error = errorAlAvanzar(servicio, etapa);
  if (error) throw new ErrorDeNegocio(error);
  const { hoy } = contextoDatos();
  const texto = nota?.trim();
  return repoServicios.actualizar(id, {
    etapas: conEtapa(servicio, etapa, (actual) => {
      const estado = siguienteEstadoDeEtapa(actual.estado);
      return {
        ...actual,
        estado,
        ...(estado === "COMPLETA" ? { fechaReal: hoy } : {}),
        ...(texto ? { nota: texto } : {}),
      };
    }),
  });
}

/** Captura lo surtido de una partida: entre cero y lo requerido. */
export async function registrarSurtido(
  id: string,
  partidaId: string,
  surtido: number,
): Promise<ServicioContratado> {
  const servicio = await servicioDe(id);
  const partida = servicio.partidas.find((p) => p.id === partidaId);
  if (!partida) {
    throw new ErrorDeNegocio("No se encontró la partida en el servicio.");
  }
  const error = errorDeSurtido(partida, surtido);
  if (error) throw new ErrorDeNegocio(error);
  return repoServicios.actualizar(id, {
    partidas: servicio.partidas.map((p) => (p.id === partidaId ? { ...p, surtido } : p)),
  });
}

export async function agregarEvidenciaDeEtapa(
  id: string,
  etapa: IdEtapaDeServicio,
  adjunto: ArchivoAdjunto,
): Promise<ServicioContratado> {
  const servicio = await servicioDe(id);
  return repoServicios.actualizar(id, {
    etapas: conEtapa(servicio, etapa, (actual) => ({
      ...actual,
      evidencia: [...actual.evidencia, adjunto],
    })),
  });
}

/** Quita un archivo; la etapa «Evidencias» completa no se queda sin ninguno. */
export async function quitarEvidenciaDeEtapa(
  id: string,
  etapa: IdEtapaDeServicio,
  adjuntoId: string,
): Promise<ServicioContratado> {
  const servicio = await servicioDe(id);
  const actual = etapaDeServicio(servicio, etapa);
  const restantes = actual.evidencia.filter((a) => a.id !== adjuntoId);
  if (etapa === "EVIDENCIAS" && actual.estado === "COMPLETA" && restantes.length === 0) {
    throw new ErrorDeNegocio(
      "La etapa de evidencias ya está completa: debe conservar al menos un archivo.",
    );
  }
  return repoServicios.actualizar(id, {
    etapas: conEtapa(servicio, etapa, (e) => ({ ...e, evidencia: restantes })),
  });
}
