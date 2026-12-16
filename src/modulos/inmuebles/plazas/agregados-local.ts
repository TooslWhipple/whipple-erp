import type { CategoriaFoto } from "@/nucleo/archivos";
import { anioDe } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { variacionPct } from "../dominio/precios";
import { margenSobreMinimo, rentaVsMinimo, type RentaVsMinimo } from "../dominio/rentas";
import type { ContratoRenta, Local, RegistroPrecio } from "../dominio/tipos";

/*
 * Arma la ficha de un local: su historial de precios, sus márgenes y la
 * categoría de sus fotos de catálogo.
 */

/** Fotos que se muestran por local, calculadas al mostrar (decisión 13). */
export const FOTOS_POR_LOCAL = 3;

/** Las fotos del giro del local, o las de local vacío si no tiene giro. */
export function categoriaFotoDe(local: Pick<Local, "giro">): CategoriaFoto {
  return local.giro ? `local-${local.giro}` : "local-vacio";
}

/** Un momento del historial: la lista y el mínimo que quedaron, y cuánto subió la lista. */
export interface EventoPrecio {
  id: string;
  fecha: FechaISO;
  anio: number;
  motivo: string;
  lista: number;
  minimo: number;
  /** Variación de la lista contra el evento anterior, en %; `null` si la lista no cambió o es el alta. */
  incrementoPct: number | null;
}

/**
 * El historial de precios en orden de fecha. Los registros seguidos con la
 * misma fecha y el mismo motivo (la lista y el mínimo de una actualización)
 * forman un solo evento, que lleva la lista y el mínimo vigentes tras él. Los
 * eventos anteriores a conocer ambos precios no se muestran.
 */
export function historialDePrecios(historial: readonly RegistroPrecio[]): EventoPrecio[] {
  const grupos: RegistroPrecio[][] = [];
  for (const registro of historial.toSorted((a, b) => a.fecha.localeCompare(b.fecha))) {
    const grupo = grupos.at(-1);
    if (
      grupo &&
      grupo[0].fecha === registro.fecha &&
      grupo[0].motivo === registro.motivo
    ) {
      grupo.push(registro);
    } else {
      grupos.push([registro]);
    }
  }
  let lista: number | null = null;
  let minimo: number | null = null;
  return grupos.flatMap((grupo, indice) => {
    const listaAnterior = lista;
    for (const registro of grupo) {
      if (registro.concepto === "LISTA") lista = registro.precio;
      else minimo = registro.precio;
    }
    if (lista === null || minimo === null) return [];
    const { fecha, motivo } = grupo[0];
    return [
      {
        id: `${fecha}-${indice}`,
        fecha,
        anio: anioDe(fecha),
        motivo,
        lista,
        minimo,
        incrementoPct:
          listaAnterior !== null && lista !== listaAnterior
            ? variacionPct(listaAnterior, lista)
            : null,
      },
    ];
  });
}

export interface MargenesLocal {
  /** Lista contra mínimo, como fracción. */
  margenLista: number;
  /** Solo si está rentado: la renta de su contrato vigente contra el mínimo. */
  renta: (RentaVsMinimo & { rentaMensual: number }) | null;
}

export function margenesDeLocal(
  local: Pick<Local, "estatus" | "precioVigente" | "precioMinimo">,
  vigente: ContratoRenta | undefined,
): MargenesLocal {
  return {
    margenLista: margenSobreMinimo(local.precioVigente, local.precioMinimo),
    renta:
      local.estatus === "OCUPADO" && vigente
        ? {
            ...rentaVsMinimo(vigente.rentaMensual, local.precioMinimo),
            rentaMensual: vigente.rentaMensual,
          }
        : null,
  };
}
