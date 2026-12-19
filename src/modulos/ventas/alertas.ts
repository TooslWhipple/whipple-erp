import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { diasEntre } from "@/nucleo/fechas";
import { formatFecha, formatMoneda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { estadoVisibleCotizacion } from "./dominio/documentos";
import type { Cotizacion } from "./dominio/tipos";

const REGLA = "ventas.cotizacion-por-vencer";

/** Días antes de la vigencia en que una cotización enviada empieza a avisar. */
export const DIAS_COTIZACION_POR_VENCER = 5;

/** Cotizaciones enviadas cuya vigencia termina en 5 días o menos; las ya vencidas no salen. */
export function alertasCotizacionesPorVencer(
  cotizaciones: readonly Cotizacion[],
  hoy: FechaISO,
): Alerta[] {
  return cotizaciones.flatMap((cotizacion) => {
    if (estadoVisibleCotizacion(cotizacion, hoy) !== "ENVIADA") {
      return [];
    }
    const faltan = diasEntre(hoy, cotizacion.vigencia);
    if (faltan > DIAS_COTIZACION_POR_VENCER) {
      return [];
    }
    return [
      {
        id: `${REGLA}:${cotizacion.id}`,
        regla: REGLA,
        etiquetaRegla: "Cotizaciones por vencer",
        modulo: "ventas",
        severidad: "ATENCION",
        titulo:
          faltan === 0
            ? `${cotizacion.folio} vence hoy`
            : `${cotizacion.folio} vence en ${faltan} días`,
        detalle: `Cotización por ${formatMoneda(cotizacion.total)}, vigente hasta el ${formatFecha(cotizacion.vigencia)}.`,
        fecha: cotizacion.vigencia,
        ruta: `/ventas/cotizaciones/${cotizacion.id}`,
        permiso: "ventas.cotizaciones.ver",
        sucursalId: cotizacion.sucursalId,
      } satisfies Alerta,
    ];
  });
}

/** Lo que carga el manifiesto: las cotizaciones de la sucursal activa. */
export async function alertasDeVentas(): Promise<Alerta[]> {
  const { repoCotizaciones } = await import("./datos/repositorios");
  return alertasCotizacionesPorVencer(
    await repoCotizaciones.listar(),
    contextoDatos().hoy,
  );
}
