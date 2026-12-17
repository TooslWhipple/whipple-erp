import type { SectorDona, TonoSerie } from "@/components/shared";
import { formatCantidad, formatNumero, formatPorcentaje } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { BarraDelDia, KgDeTipo, PuntoAcumulado } from "./dominio/indicadores";
import { TIPO_DE_RESIDUO } from "./dominio/residuos";

/* Funciones puras de presentación del resumen del mes (paso 10). */

const TONOS_DONA: readonly TonoSerie[] = [
  "serie1",
  "serie2",
  "serie3",
  "serie4",
  "serie5",
  "serie6",
];

export interface DeltaDeVariacion {
  texto: string;
  direccion: "sube" | "baja";
  /** Subir residuos es malo (rojo); bajarlos, bueno (verde). */
  tono: "peligro" | "positivo";
}

/**
 * El comparativo con el mes anterior para `KpiCard.delta`, sin flecha (la
 * dibuja la tarjeta). Sin comparativo o sin cambio no hay delta: el "igual"
 * va en el subtexto (`subtextoDelRecolectado`), porque no tiene dirección.
 */
export function deltaDeVariacion(
  variacion: number | undefined,
): DeltaDeVariacion | undefined {
  if (variacion === undefined || variacion === 0) return undefined;
  const porcentaje = formatPorcentaje(Math.abs(variacion), 0);
  return variacion > 0
    ? {
        texto: `${porcentaje} más que el mes anterior`,
        direccion: "sube",
        tono: "peligro",
      }
    : {
        texto: `${porcentaje} menos que el mes anterior`,
        direccion: "baja",
        tono: "positivo",
      };
}

/** Los kilos del mes y, si no cambió contra el mes anterior, "Igual que el mes anterior". */
export function subtextoDelRecolectado(
  kg: number,
  variacion: number | undefined,
): string {
  return variacion === 0 ? `${formatKg(kg)} · Igual que el mes anterior` : formatKg(kg);
}

/** "1.8 toneladas". */
export function formatToneladas(toneladas: number): string {
  return formatCantidad(toneladas, "tonelada", "toneladas");
}

/** "1,250 kg". */
export function formatKg(kg: number): string {
  return `${formatNumero(kg)} kg`;
}

/** "312.5 kg CO2e". */
export function formatCo2e(kg: number): string {
  return `${formatNumero(kg)} kg CO2e`;
}

/** Etiqueta del eje: el día del mes, sin ceros a la izquierda. */
function diaDe(fecha: FechaISO): string {
  return String(Number(fecha.slice(8, 10)));
}

/** Puntos de la gráfica de acumulado, con el día como eje. */
export function datosDeAcumulado(
  puntos: readonly PuntoAcumulado[],
): { dia: string; kg: number }[] {
  return puntos.map((p) => ({ dia: diaDe(p.fecha), kg: p.kg }));
}

/** Barras por día, con el día como eje. */
export function datosDeBarras(
  barras: readonly BarraDelDia[],
): { dia: string; manejoEspecial: number; peligrosos: number }[] {
  return barras.map((b) => ({
    dia: diaDe(b.fecha),
    manejoEspecial: b.manejoEspecial,
    peligrosos: b.peligrosos,
  }));
}

/** Sectores de la dona: de más a menos kilos, cada uno con un tono distinto. */
export function sectoresDeDona(distribucion: readonly KgDeTipo[]): SectorDona[] {
  return [...distribucion]
    .sort((a, b) => b.kg - a.kg)
    .map((d, i) => ({
      id: d.tipo,
      etiqueta: TIPO_DE_RESIDUO[d.tipo].nombre,
      valor: d.kg,
      tono: TONOS_DONA[i % TONOS_DONA.length],
    }));
}
