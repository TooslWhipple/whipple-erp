import type { TonoChip } from "@/components/shared";
import type { PartidaObra } from "@/modulos/catalogos";
import type { Proyecto } from "@/modulos/proyectos";
import type { FechaISO } from "@/nucleo/tipos";

import {
  estadoEnPortal,
  licitacionesDeProveedor,
  rondaAbierta,
  type EstadoEnPortal,
} from "../dominio/licitacion";
import type { Licitacion, PropuestaRonda } from "../dominio/tipos";

/** Etiqueta y tono de cómo ve el contratista cada licitación. */
export const ESTADO_PORTAL: Readonly<
  Record<EstadoEnPortal, { etiqueta: string; tono: TonoChip }>
> = {
  POR_RESPONDER: { etiqueta: "Por responder", tono: "ambar" },
  RESPONDIDA: { etiqueta: "Respondida", tono: "verde" },
  RONDA_CERRADA: { etiqueta: "Ronda cerrada", tono: "neutro" },
  FUERA: { etiqueta: "Fuera de la ronda", tono: "neutro" },
};

/**
 * La licitación con solo lo que le toca ver a un contratista: su invitación,
 * su propuesta y su descarte. Nunca lleva precios, montos ni nombres de otros.
 */
export function recortarParaProveedor(
  licitacion: Licitacion,
  proveedorId: string,
): Licitacion {
  const esGanador = licitacion.ganadorId === proveedorId;
  return {
    id: licitacion.id,
    sucursalId: licitacion.sucursalId,
    creadoEn: licitacion.creadoEn,
    actualizadoEn: licitacion.actualizadoEn,
    folio: licitacion.folio,
    proyectoId: licitacion.proyectoId,
    partida: licitacion.partida,
    presupuestoBase: 0,
    invitados: licitacion.invitados.filter((id) => id === proveedorId),
    descartados: licitacion.descartados.filter((d) => d.proveedorId === proveedorId),
    rondas: licitacion.rondas.map((ronda) => ({
      ...ronda,
      propuestas: ronda.propuestas.filter((p) => p.proveedorId === proveedorId),
    })),
    estado: licitacion.estado,
    ...(esGanador
      ? { ganadorId: proveedorId, montoAdjudicado: licitacion.montoAdjudicado }
      : {}),
    conceptos: licitacion.conceptos,
    invitaciones: licitacion.invitaciones.filter((i) => i.proveedorId === proveedorId),
  };
}

export interface FilaPortal {
  id: string;
  folio: string;
  proyecto: string;
  partida: PartidaObra;
  /** Ronda abierta o, si no hay, la última. */
  ronda: number | null;
  fecha: FechaISO | null;
  estado: EstadoEnPortal;
  /** Monto de la propuesta propia en esa ronda, si ya respondió. */
  montoPropio?: number;
}

function nombreProyecto(
  proyectos: readonly Pick<Proyecto, "id" | "nombre">[],
  id: string,
) {
  return proyectos.find((p) => p.id === id)?.nombre ?? "Proyecto";
}

/** Licitaciones donde el proveedor está invitado, con solo sus datos. */
export function filasPortal(
  licitaciones: readonly Licitacion[],
  proyectos: readonly Pick<Proyecto, "id" | "nombre">[],
  proveedorId: string,
): FilaPortal[] {
  return licitacionesDeProveedor(licitaciones, proveedorId)
    .map((completa) => {
      const licitacion = recortarParaProveedor(completa, proveedorId);
      const ronda = rondaAbierta(licitacion) ?? licitacion.rondas.at(-1);
      const propia = ronda?.propuestas.find((p) => p.proveedorId === proveedorId);
      return {
        id: licitacion.id,
        folio: licitacion.folio,
        proyecto: nombreProyecto(proyectos, licitacion.proyectoId),
        partida: licitacion.partida,
        ronda: ronda?.numero ?? null,
        fecha: ronda?.fecha ?? null,
        estado: estadoEnPortal(licitacion, proveedorId),
        ...(propia?.respondio && propia.monto !== undefined
          ? { montoPropio: propia.monto }
          : {}),
      };
    })
    .sort((a, b) => (b.fecha ?? "").localeCompare(a.fecha ?? ""));
}

export interface VistaPortal {
  /** La licitación recortada a lo del proveedor. */
  licitacion: Licitacion;
  proyecto: string;
  estado: EstadoEnPortal;
  /** Número de la ronda abierta, si la hay. */
  rondaAbierta?: number;
  /** Propuesta propia en la ronda abierta (o en la última, si ya cerró). */
  propuesta?: PropuestaRonda;
}

/** Lo que ve el contratista de una licitación; `null` si no está invitado. */
export function vistaPortal(
  licitaciones: readonly Licitacion[],
  proyectos: readonly Pick<Proyecto, "id" | "nombre">[],
  licitacionId: string,
  proveedorId: string,
): VistaPortal | null {
  const completa = licitacionesDeProveedor(licitaciones, proveedorId).find(
    (l) => l.id === licitacionId,
  );
  if (!completa) return null;
  const licitacion = recortarParaProveedor(completa, proveedorId);
  const abierta = rondaAbierta(licitacion);
  const ronda = abierta ?? licitacion.rondas.at(-1);
  return {
    licitacion,
    proyecto: nombreProyecto(proyectos, licitacion.proyectoId),
    estado: estadoEnPortal(licitacion, proveedorId),
    ...(abierta ? { rondaAbierta: abierta.numero } : {}),
    ...(ronda?.propuestas[0] ? { propuesta: ronda.propuestas[0] } : {}),
  };
}
