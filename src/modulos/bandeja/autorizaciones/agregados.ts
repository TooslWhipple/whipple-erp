import type { TonoChip } from "@/components/shared";
import {
  porResolver,
  type Autorizacion,
  type EstadoAutorizacion,
} from "@/nucleo/autorizaciones";
import type { Rol } from "@/nucleo/sesion/tipos";

export type VistaAutorizaciones = "POR_RESOLVER" | "MIS_SOLICITUDES" | "RESUELTAS";

export const VISTAS: readonly { valor: VistaAutorizaciones; etiqueta: string }[] = [
  { valor: "POR_RESOLVER", etiqueta: "Por resolver" },
  { valor: "MIS_SOLICITUDES", etiqueta: "Mis solicitudes" },
  { valor: "RESUELTAS", etiqueta: "Resueltas" },
];

export const ETIQUETA_ESTADO_AUTORIZACION: Readonly<Record<EstadoAutorizacion, string>> =
  {
    PENDIENTE: "Pendiente",
    AUTORIZADA: "Autorizada",
    RECHAZADA: "Rechazada",
    CANCELADA: "Cancelada",
  };

export const TONO_ESTADO_AUTORIZACION: Readonly<Record<EstadoAutorizacion, TonoChip>> = {
  PENDIENTE: "ambar",
  AUTORIZADA: "verde",
  RECHAZADA: "rojo",
  CANCELADA: "neutro",
};

function masRecientePrimero(a: Autorizacion, b: Autorizacion): number {
  return b.creadoEn.localeCompare(a.creadoEn) || b.folio.localeCompare(a.folio);
}

/**
 * Las autorizaciones de cada vista: las que mi rol puede resolver y no solicité
 * yo; todas las que solicité yo; y las que ya no están pendientes.
 */
export function filasDeVista(
  autorizaciones: readonly Autorizacion[],
  vista: VistaAutorizaciones,
  usuarioId: string,
  rol: Pick<Rol, "permisos"> | undefined,
): Autorizacion[] {
  const filas =
    vista === "POR_RESOLVER"
      ? porResolver(autorizaciones, usuarioId, rol)
      : vista === "MIS_SOLICITUDES"
        ? autorizaciones.filter((a) => a.solicitadaPor === usuarioId)
        : autorizaciones.filter((a) => a.estado !== "PENDIENTE");
  return [...filas].sort(masRecientePrimero);
}
