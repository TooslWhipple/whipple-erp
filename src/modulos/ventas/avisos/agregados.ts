import type { TonoChip } from "@/components/shared";
import { normalizarBusqueda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import {
  cotizacionAvisable,
  cuerpoDeAviso,
  type AvisoWhatsapp,
  type DatosDeAviso,
  type EstadoDeAviso,
  type EventoDeAviso,
} from "../dominio/avisos";
import type { Cotizacion } from "../dominio/tipos";
import { visiblesPara } from "../dominio/visibilidad";

/** Pestañas de la pantalla: los borradores por enviar, el historial y las plantillas. */
export type PestanaAvisos = "BORRADORES" | "HISTORIAL" | "PLANTILLAS";

export const TONO_ESTADO_DE_AVISO: Record<EstadoDeAviso, TonoChip> = {
  BORRADOR: "ambar",
  ENVIADO: "verde",
  DESCARTADO: "neutro",
};

/** Los avisos que ve el usuario: un vendedor, los suyos; quien ve al equipo, todos. */
export function avisosVisibles(
  avisos: readonly AvisoWhatsapp[],
  usuarioId: string | undefined,
  verEquipo: boolean,
): AvisoWhatsapp[] {
  return visiblesPara(avisos, usuarioId, verEquipo);
}

/** Fecha que se muestra de un aviso: el envío o, si no salió, la última modificación. */
export function fechaDeAviso(aviso: AvisoWhatsapp): string {
  return aviso.enviadoEn ?? aviso.actualizadoEn;
}

/** Borradores por enviar, o el historial (enviados y descartados), de lo más reciente a lo más antiguo. */
export function avisosDePestana(
  avisos: readonly AvisoWhatsapp[],
  pestana: Exclude<PestanaAvisos, "PLANTILLAS">,
): AvisoWhatsapp[] {
  return avisos
    .filter((aviso) =>
      pestana === "BORRADORES"
        ? aviso.estado === "BORRADOR"
        : aviso.estado !== "BORRADOR",
    )
    .sort((a, b) => fechaDeAviso(b).localeCompare(fechaDeAviso(a)));
}

export function conteoPorEstado(
  avisos: readonly AvisoWhatsapp[],
): Record<EstadoDeAviso, number> {
  const conteo: Record<EstadoDeAviso, number> = {
    BORRADOR: 0,
    ENVIADO: 0,
    DESCARTADO: 0,
  };
  for (const aviso of avisos) {
    conteo[aviso.estado] += 1;
  }
  return conteo;
}

/** Búsqueda por folio del documento o por nombre del destinatario, sin acentos ni mayúsculas. */
export function buscarAvisos(
  avisos: readonly AvisoWhatsapp[],
  texto: string,
): AvisoWhatsapp[] {
  const buscado = normalizarBusqueda(texto);
  if (buscado === "") {
    return [...avisos];
  }
  return avisos.filter((aviso) =>
    normalizarBusqueda(`${aviso.origen.folio ?? ""} ${aviso.destinatario}`).includes(
      buscado,
    ),
  );
}

/** Cotizaciones a las que se les puede proponer un aviso: enviadas o aceptadas y vigentes. */
export function cotizacionesParaAvisar(
  cotizaciones: readonly Cotizacion[],
  hoy: FechaISO,
): Cotizacion[] {
  return cotizaciones
    .filter((cotizacion) => cotizacionAvisable(cotizacion, hoy))
    .sort(
      (a, b) => a.vigencia.localeCompare(b.vigencia) || a.folio.localeCompare(b.folio),
    );
}

/** Datos ficticios con que se ve una plantilla antes de guardarla. */
export const DATOS_DE_EJEMPLO: DatosDeAviso = {
  cliente: "Laura Garza",
  vendedor: "Tu asesor",
  folio: "COT-2026-0042",
  total: 48_720,
  vigencia: "2026-12-31",
  entrega: "2026-12-18",
  factura: "A-2026-0137",
};

/** Cómo se vería el aviso con los datos de ejemplo. */
export function vistaPreviaDePlantilla(evento: EventoDeAviso, cuerpo: string): string {
  return cuerpoDeAviso({ evento, cuerpo }, DATOS_DE_EJEMPLO);
}
