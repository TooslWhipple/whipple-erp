import { aCsv } from "@/nucleo/csv";
import type { FechaISO } from "@/nucleo/tipos";

import type { ClienteGenerador, TableroDeRecoleccion } from "../datos/lectura";
import { ETIQUETA_CLASIFICACION, TIPO_DE_RESIDUO, co2eDe } from "../dominio/residuos";
import type { PartidaDeResiduo } from "../dominio/tipos";

/* Reporte del mes de un cliente generador (decisión 13): contenido y CSV, puros. */

export interface TipoDelReporte {
  nombre: string;
  clasificacion: string;
  kg: number;
  co2eKg: number;
}

export interface ServicioDelReporte {
  folio: string;
  fecha: FechaISO;
  kg: number;
  co2eKg: number;
  partidas: PartidaDeResiduo[];
}

export interface ResumenDeReporte {
  clienteId: string;
  cliente: string;
  /** "AAAA-MM". */
  mes: string;
  kg: number;
  toneladas: number;
  co2eKg: number;
  variacion: number | undefined;
  porTipo: TipoDelReporte[];
  servicios: ServicioDelReporte[];
}

/** El contenido del reporte: solo los servicios recolectados del mes, del más antiguo al más reciente. */
export function resumenDeReporte(
  cliente: ClienteGenerador,
  mes: string,
  tablero: Pick<TableroDeRecoleccion, "indicadores" | "distribucion" | "serviciosDelMes">,
): ResumenDeReporte {
  const { indicadores, distribucion } = tablero;
  return {
    clienteId: cliente.id,
    cliente: cliente.nombre,
    mes,
    kg: indicadores.kg,
    toneladas: indicadores.toneladas,
    co2eKg: indicadores.co2eKg,
    variacion: indicadores.variacion,
    porTipo: [...distribucion.MANEJO_ESPECIAL, ...distribucion.PELIGROSO].map((d) => ({
      nombre: TIPO_DE_RESIDUO[d.tipo].nombre,
      clasificacion: ETIQUETA_CLASIFICACION[TIPO_DE_RESIDUO[d.tipo].clasificacion],
      kg: d.kg,
      co2eKg: d.co2eKg,
    })),
    servicios: tablero.serviciosDelMes
      .filter((f) => f.kg > 0)
      .map((f) => ({
        folio: f.servicio.folio,
        fecha: f.fecha,
        kg: f.kg,
        co2eKg: f.co2eKg,
        partidas: f.servicio.partidas,
      }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.folio.localeCompare(b.folio)),
  };
}

export const ENCABEZADOS_CSV: readonly string[] = [
  "Folio",
  "Fecha",
  "Tipo de residuo",
  "Clasificación",
  "Kg",
  "Kg CO2e",
];

/** Una fila por servicio y tipo de residuo, con kilos y CO2e en número crudo. */
export function csvDelReporte(resumen: ResumenDeReporte): string {
  return aCsv(
    ENCABEZADOS_CSV,
    resumen.servicios.flatMap((s) =>
      s.partidas.map((p) => [
        s.folio,
        s.fecha,
        TIPO_DE_RESIDUO[p.tipo].nombre,
        ETIQUETA_CLASIFICACION[TIPO_DE_RESIDUO[p.tipo].clasificacion],
        p.kg,
        co2eDe([p]),
      ]),
    ),
  );
}

/** Nombre del archivo CSV: "recoleccion-<cliente>-<mes>.csv". */
export function nombreDelCsv(
  resumen: Pick<ResumenDeReporte, "clienteId" | "mes">,
): string {
  return `recoleccion-${resumen.clienteId}-${resumen.mes}.csv`;
}
