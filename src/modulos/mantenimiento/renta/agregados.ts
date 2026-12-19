import type { FechaISO } from "@/nucleo/tipos";

import { tarjetasDeRenta, type ModoRenta } from "../dominio/armables";
import { tipoDe } from "../dominio/activos";
import type { Activo, TipoDeEquipo } from "../dominio/tipos";

/** Los tipos para las pastillas: los armables primero, como en la referencia. */
export function tiposDeRenta(tipos: readonly TipoDeEquipo[]): TipoDeEquipo[] {
  return [...tipos].sort(
    (a, b) =>
      Number(b.componentes.length > 0) - Number(a.componentes.length > 0) ||
      a.nombre.localeCompare(b.nombre, "es"),
  );
}

/** Tarjetas de un tipo en un modo: una por zona y la del total. */
export function vistaDeRenta(
  tipos: readonly TipoDeEquipo[],
  activos: readonly Activo[],
  tipoClave: string,
  modo: ModoRenta,
  hoy: FechaISO,
): { tipo: TipoDeEquipo } & ReturnType<typeof tarjetasDeRenta> {
  const tipo = tipoDe(tipos, tipoClave);
  return { tipo, ...tarjetasDeRenta(tipo, activos, modo, hoy) };
}
