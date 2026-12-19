"use client";

import { useConsulta } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { useSesion } from "@/nucleo/sesion/use-sesion";
import type { FechaISO } from "@/nucleo/tipos";

import { leerDatosDelPortal } from "../datos/lectura";
import type { DatosDelPortal, OpcionesDelPortal } from "../dominio/tipos";

export interface EstadoDelPortal {
  /** La sesión ya cargó y su usuario no tiene proveedor ligado (un rol de sistema). */
  sinProveedor: boolean;
  proveedorId?: string;
  datos?: DatosDelPortal;
  cargando: boolean;
  error: Error | null;
  /** Qué soluciones que el portal consulta están prendidas. */
  soluciones: OpcionesDelPortal;
  hoy: FechaISO;
}

/**
 * Los datos del portal del proveedor de la sesión. La clave lleva el
 * proveedor, el día y las cuatro soluciones: prender o apagar una recarga.
 * Sin proveedor ligado no se lee nada.
 */
export function usePortal(): EstadoDelPortal {
  const sesion = useSesion();
  const proveedorId = sesion.usuario?.proveedorId;
  const soluciones: OpcionesDelPortal = {
    pedidosYBackorder: useSolucionActiva("pedidos-y-backorder"),
    mercanciaDanada: useSolucionActiva("mercancia-danada"),
    discrepanciasDeFacturas: useSolucionActiva("discrepancias-de-facturas"),
    scorecardDeProveedores: useSolucionActiva("scorecard-de-proveedores"),
  };
  const hoy = hoyReal();
  const consulta = useConsulta(
    [
      "portal-de-proveedores",
      proveedorId ?? "",
      hoy,
      soluciones.pedidosYBackorder,
      soluciones.mercanciaDanada,
      soluciones.discrepanciasDeFacturas,
      soluciones.scorecardDeProveedores,
    ],
    async () => (proveedorId ? leerDatosDelPortal(proveedorId, hoy, soluciones) : null),
  );
  return {
    sinProveedor: !sesion.cargando && sesion.usuario !== undefined && !proveedorId,
    ...(proveedorId ? { proveedorId } : {}),
    ...(consulta.datos ? { datos: consulta.datos } : {}),
    cargando: sesion.cargando || (proveedorId !== undefined && consulta.cargando),
    error: consulta.error,
    soluciones,
    hoy,
  };
}
