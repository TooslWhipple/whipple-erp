import { StatusChip } from "@/components/shared";
import { formatNumero, formatPorcentaje } from "@/nucleo/formato";

import { tonoDeMargen } from "../dominio/proyeccion";
import type { ClaseDeGanado } from "../dominio/tipos";

/* Piezas compartidas de las pantallas de ganadería (y del sub-plan 19b). */

/** Ganancia diaria de peso con hasta dos decimales: "1.55 kg/d". */
export function formatGdp(valor: number): string {
  return `${formatNumero(valor)} kg/d`;
}

/** Una fracción de margen en puntos porcentuales con un decimal: 0.0123 son 1.2 puntos. */
export function enPuntos(fraccion: number): number {
  return Math.round(fraccion * 1000) / 10;
}

/** Margen en porcentaje: verde si alcanza el objetivo de su clase, ámbar si no. */
export function ChipDeMargen({
  margen,
  clase,
}: {
  margen: number;
  clase: ClaseDeGanado;
}) {
  return (
    <StatusChip tono={tonoDeMargen(margen, clase)} etiqueta={formatPorcentaje(margen)} />
  );
}
