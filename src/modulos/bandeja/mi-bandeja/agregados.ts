import type { TonoChip } from "@/components/shared";
import type { Alerta, SeveridadAlerta } from "@/nucleo/alertas/tipos";
import { misSolicitudes, porResolver, type Autorizacion } from "@/nucleo/autorizaciones";
import type { Rol } from "@/nucleo/sesion/tipos";

export const ETIQUETA_SEVERIDAD: Readonly<Record<SeveridadAlerta, string>> = {
  URGENTE: "Urgente",
  ATENCION: "Atención",
  INFO: "Informativa",
};

export const TONO_SEVERIDAD: Readonly<Record<SeveridadAlerta, TonoChip>> = {
  URGENTE: "rojo",
  ATENCION: "ambar",
  INFO: "azul",
};

export interface BloquesBandeja {
  /** Autorizaciones cuyo paso actual puede resolver esta persona. */
  porResolver: Autorizacion[];
  /** Solicitudes pendientes que hizo esta persona. */
  misSolicitudes: Autorizacion[];
  /** Alertas urgentes y de atención con ruta accesible. */
  alertas: Alerta[];
}

/**
 * Los tres bloques de Mi bandeja. Sin la solución de autorizaciones, quien
 * llama pasa `autorizaciones` vacío y solo quedan las alertas.
 */
export function bloquesDeBandeja(entrada: {
  autorizaciones: readonly Autorizacion[];
  /** Ya filtradas con `alertasVisibles`. */
  alertas: readonly Alerta[];
  usuarioId: string;
  rol: Pick<Rol, "permisos"> | undefined;
  esAccesible: (ruta: string) => boolean;
}): BloquesBandeja {
  const { autorizaciones, alertas, usuarioId, rol, esAccesible } = entrada;
  return {
    porResolver: porResolver(autorizaciones, usuarioId, rol),
    misSolicitudes: misSolicitudes(autorizaciones, usuarioId),
    alertas: alertas.filter(
      (alerta) => alerta.severidad !== "INFO" && esAccesible(alerta.ruta),
    ),
  };
}

/** Ruta de una autorización en su pantalla. */
export function rutaDeAutorizacion(autorizacion: Pick<Autorizacion, "id">): string {
  return `/bandeja/autorizaciones?id=${autorizacion.id}`;
}
