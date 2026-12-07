import {
  diasEntre,
  inicioDeMes,
  lunesDeSemana,
  mesDe,
  sumarDias,
  sumarMeses,
} from "@/nucleo/fechas";
import { formatFecha, formatMesAnio } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { ETIQUETA_FASE, FASES_CRONOGRAMA } from "../dominio/obra";
import type { ActividadCronograma, FaseCronograma } from "../dominio/tipos";

/** Tramo de una barra, en fracciones (0-1) del rango del cronograma. */
export interface TramoGantt {
  desde: FechaISO;
  hasta: FechaISO;
  /** Posición del inicio. */
  inicio: number;
  /** Ancho de la barra. */
  ancho: number;
}

export interface FilaGantt {
  id: string;
  etiqueta: string;
  plan: TramoGantt;
  /** De su inicio real a su fin real, o a hoy si sigue en curso. */
  real?: TramoGantt;
  /** Sin fin real y con el fin planeado ya pasado. */
  atrasada: boolean;
  terminada: boolean;
}

export interface GrupoGantt {
  fase: FaseCronograma;
  etiqueta: string;
  filas: FilaGantt[];
}

export interface MarcaGantt {
  fecha: FechaISO;
  etiqueta: string;
  posicion: number;
}

export type EscalaGantt = "SEMANAS" | "MESES";

export interface ViewModelGantt {
  desde: FechaISO;
  hasta: FechaISO;
  escala: EscalaGantt;
  marcas: MarcaGantt[];
  /** Posición (0-1) de hoy. */
  hoy: number;
  grupos: GrupoGantt[];
}

/** Hasta medio año el Gantt va por semanas; más largo, por meses. */
const DIAS_MAXIMOS_EN_SEMANAS = 182;

/**
 * Posiciona cada actividad del cronograma en proporción a sus fechas dentro
 * del rango (que siempre incluye a hoy), listo para pintarse con porcentajes.
 */
export function viewModelGantt(
  actividades: readonly ActividadCronograma[],
  hoy: FechaISO,
): ViewModelGantt | null {
  if (actividades.length === 0) return null;
  const fechas = actividades.flatMap((a) =>
    [a.inicioPlan, a.finPlan, a.inicioReal, a.finReal].filter(
      (f): f is FechaISO => f !== undefined,
    ),
  );
  const desde = fechas.reduce((min, f) => (f < min ? f : min), hoy);
  // El rango termina al final del último día.
  const hasta = sumarDias(
    fechas.reduce((max, f) => (f > max ? f : max), hoy),
    1,
  );
  const total = Math.max(1, diasEntre(desde, hasta));
  const posicion = (fecha: FechaISO) => diasEntre(desde, fecha) / total;
  const tramo = (inicio: FechaISO, fin: FechaISO): TramoGantt => ({
    desde: inicio,
    hasta: fin,
    inicio: posicion(inicio),
    ancho: Math.max(0, diasEntre(inicio, fin) + 1) / total,
  });

  const escala: EscalaGantt = total <= DIAS_MAXIMOS_EN_SEMANAS ? "SEMANAS" : "MESES";
  const marcas: MarcaGantt[] = [];
  if (escala === "SEMANAS") {
    const paso = total > 12 * 7 ? 14 : 7;
    for (let f = lunesDeSemana(desde); f < hasta; f = sumarDias(f, paso)) {
      if (f >= desde)
        marcas.push({ fecha: f, etiqueta: formatFecha(f), posicion: posicion(f) });
    }
  } else {
    for (let f = inicioDeMes(desde); f < hasta; f = sumarMeses(f, 1)) {
      if (f >= desde) {
        marcas.push({
          fecha: f,
          etiqueta: formatMesAnio(mesDe(f)),
          posicion: posicion(f),
        });
      }
    }
  }

  const grupos = FASES_CRONOGRAMA.map<GrupoGantt>((fase) => ({
    fase,
    etiqueta: ETIQUETA_FASE[fase],
    filas: actividades
      .filter((a) => a.fase === fase)
      .sort(
        (a, b) => a.inicioPlan.localeCompare(b.inicioPlan) || a.id.localeCompare(b.id),
      )
      .map<FilaGantt>((a) => ({
        id: a.id,
        etiqueta: a.titulo,
        plan: tramo(a.inicioPlan, a.finPlan),
        real: a.inicioReal ? tramo(a.inicioReal, a.finReal ?? hoy) : undefined,
        atrasada: a.finReal === undefined && a.finPlan < hoy,
        terminada: a.finReal !== undefined,
      })),
  })).filter((g) => g.filas.length > 0);

  return { desde, hasta, escala, marcas, hoy: posicion(hoy), grupos };
}
