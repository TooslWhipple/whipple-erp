import type { TonoChip } from "@/components/shared";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import {
  esSala,
  estadoDeOficina,
  resumenDelPiso,
  type ResumenDelPiso,
} from "../dominio/oficinas";
import { franjasLibres, salaOcupadaAhora, textoDeFranjas } from "../dominio/salas";
import type {
  ApartadoDeOficina,
  ContratoDeOficina,
  Espacio,
  EstadoDeOficina,
  LugarDeSede,
  OcupacionDeSala,
  PisoDeSede,
  SedeDeEspacios,
} from "../dominio/tipos";

/*
 * Lo que pinta el plano de disponibilidad (decisiones 3, 5 y 8 del sub-plan
 * 12b): solo los espacios publicados y visibles del piso, cada uno en su lugar
 * y con su estado del momento, y el resumen contado del propio plano.
 */

/** Margen del lienzo alrededor de los lugares, en unidades del SVG. */
const MARGEN_DEL_LIENZO = 16;

/** Dominio simulado del link para prospectos: no hay ruta pública (fuera de alcance). */
export const DOMINIO_LINK_PROSPECTOS = "https://espacios.grupodemo.mx/disponibilidad";

export type EstadoDeSala = "LIBRE_AHORA" | "OCUPADA_AHORA";

export const ETIQUETA_ESTADO_DE_SALA: Record<EstadoDeSala, string> = {
  LIBRE_AHORA: "Sala libre ahora",
  OCUPADA_AHORA: "Sala ocupada ahora",
};

export const TONO_ESTADO_DE_SALA: Record<EstadoDeSala, TonoChip> = {
  LIBRE_AHORA: "azul",
  OCUPADA_AHORA: "morado",
};

export type LugarDelPlano =
  | { tipo: "OFICINA"; lugar: LugarDeSede; espacio: Espacio; estado: EstadoDeOficina }
  | {
      tipo: "SALA";
      lugar: LugarDeSede;
      espacio: Espacio;
      estado: EstadoDeSala;
      franjas: string;
    };

export interface PlanoDelPiso {
  lugares: LugarDelPlano[];
  resumen: ResumenDelPiso;
  ancho: number;
  alto: number;
}

/** Un espacio sale en el plano si está publicado y marcado «visible en disponibilidad». */
export function saleEnElPlano(espacio: Espacio): boolean {
  return espacio.estado === "PUBLICADO" && espacio.publicacion.enDisponibilidad;
}

/** Los espacios del piso que se dibujan. */
export function espaciosDelPlano(
  espacios: readonly Espacio[],
  pisoId: string,
): Espacio[] {
  return espacios.filter(
    (espacio) => espacio.pisoId === pisoId && saleEnElPlano(espacio),
  );
}

/**
 * El plano de un piso: cada espacio dibujado en su lugar con su estado (la
 * oficina por contrato y apartado, la sala por su ocupación de ahora y sus
 * huecos del día) y el resumen contado de esos mismos espacios.
 */
export function planoDelPiso(entrada: {
  piso: PisoDeSede;
  espacios: readonly Espacio[];
  contratos: readonly ContratoDeOficina[];
  apartados: readonly ApartadoDeOficina[];
  reservas: readonly OcupacionDeSala[];
  hoy: FechaISO;
  ahora: MomentoISO;
}): PlanoDelPiso {
  const { piso, contratos, apartados, reservas, hoy, ahora } = entrada;
  const lugarPorId = new Map(piso.lugares.map((lugar) => [lugar.id, lugar]));
  const lugares = espaciosDelPlano(entrada.espacios, piso.id).flatMap(
    (espacio): LugarDelPlano[] => {
      const lugar = lugarPorId.get(espacio.lugarId);
      if (!lugar) return [];
      if (esSala(espacio.tipo)) {
        return [
          {
            tipo: "SALA",
            lugar,
            espacio,
            estado: salaOcupadaAhora(reservas, espacio.id, ahora)
              ? "OCUPADA_AHORA"
              : "LIBRE_AHORA",
            franjas: textoDeFranjas(franjasLibres(reservas, espacio.id, hoy)),
          },
        ];
      }
      return [
        {
          tipo: "OFICINA",
          lugar,
          espacio,
          estado: estadoDeOficina(espacio.id, contratos, apartados, hoy, ahora),
        },
      ];
    },
  );
  const estados = new Map(
    lugares.flatMap((l) =>
      l.tipo === "OFICINA" ? [[l.espacio.id, l.estado] as const] : [],
    ),
  );
  return {
    lugares,
    resumen: resumenDelPiso(
      lugares.map((l) => l.espacio),
      estados,
    ),
    ancho:
      Math.max(0, ...piso.lugares.map((lugar) => lugar.x + lugar.w)) + MARGEN_DEL_LIENZO,
    alto:
      Math.max(0, ...piso.lugares.map((lugar) => lugar.y + lugar.h)) + MARGEN_DEL_LIENZO,
  };
}

/** Los espacios de la sede que lleva el link para prospectos: publicados y con su casilla. */
export function espaciosDelLink(espacios: readonly Espacio[], sedeId: string): Espacio[] {
  return espacios.filter(
    (espacio) =>
      espacio.sedeId === sedeId &&
      espacio.estado === "PUBLICADO" &&
      espacio.publicacion.enLinkProspectos,
  );
}

/** El link de demostración del plano de una sede. */
export function linkDelPlano(sede: Pick<SedeDeEspacios, "id">): string {
  return `${DOMINIO_LINK_PROSPECTOS}/${sede.id}`;
}
