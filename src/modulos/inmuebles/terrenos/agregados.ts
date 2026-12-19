import type { Usuario } from "@/nucleo/sesion/tipos";
import type { FechaISO } from "@/nucleo/tipos";

import {
  ETAPAS_DESARROLLO,
  ETIQUETA_ETAPA,
  avanceEsperado,
  semaforoDesarrollo,
} from "./dominio/desarrollos";
import {
  agruparPorManzana,
  conteoPorEstado,
  valorDeLotes,
  type Manzana,
  type ValorDeLotes,
} from "./dominio/lotes";
import type { Desarrollo, EstadoLote, Lote, Semaforo } from "./dominio/tipos";

export interface FilaDesarrollo {
  desarrollo: Desarrollo;
  semaforo: Semaforo;
  /** Avance esperado a hoy, de 0 a 100. */
  esperado: number;
  responsable: string | undefined;
  lotes: number;
  conteo: Record<EstadoLote, number>;
  valor: ValorDeLotes;
}

export function filasDesarrollos(
  desarrollos: readonly Desarrollo[],
  lotes: readonly Lote[],
  usuarios: readonly Pick<Usuario, "id" | "nombre">[],
  hoy: FechaISO,
): FilaDesarrollo[] {
  return desarrollos.map((desarrollo) => {
    const suyos = lotes.filter((l) => l.desarrolloId === desarrollo.id);
    return {
      desarrollo,
      semaforo: semaforoDesarrollo(desarrollo, hoy),
      esperado: avanceEsperado(desarrollo, hoy),
      responsable: usuarios.find((u) => u.id === desarrollo.responsableId)?.nombre,
      lotes: suyos.length,
      conteo: conteoPorEstado(suyos),
      valor: valorDeLotes(suyos),
    };
  });
}

/** Columnas del tablero: una por etapa, en orden; conserva el tipo de fila que recibe. */
export function columnasPorEtapa<F extends FilaDesarrollo>(filas: readonly F[]) {
  return ETAPAS_DESARROLLO.map((etapa) => ({
    id: etapa,
    titulo: ETIQUETA_ETAPA[etapa],
    items: filas.filter((f) => f.desarrollo.etapa === etapa),
  }));
}

export interface IndicadoresTerrenos {
  desarrollos: number;
  atrasados: number;
  lotesDisponibles: number;
  valorVendido: number;
}

export function indicadoresTerrenos(
  filas: readonly FilaDesarrollo[],
): IndicadoresTerrenos {
  return {
    desarrollos: filas.length,
    atrasados: filas.filter((f) => f.semaforo === "ROJO").length,
    lotesDisponibles: filas.reduce((s, f) => s + f.conteo.DISPONIBLE, 0),
    valorVendido: filas.reduce((s, f) => s + f.valor.vendido, 0),
  };
}

export interface Cuadricula {
  manzanas: Manzana[];
  /** Lotes de la manzana más larga: el ancho de la cuadrícula. */
  columnas: number;
  celdas: number;
  conteo: Record<EstadoLote, number>;
}

/** La cuadrícula de la lotificación: los lotes del desarrollo agrupados por manzana. */
export function cuadriculaDe(lotesDelDesarrollo: readonly Lote[]): Cuadricula {
  const manzanas = agruparPorManzana(lotesDelDesarrollo);
  return {
    manzanas,
    columnas: Math.max(0, ...manzanas.map((m) => m.lotes.length)),
    celdas: lotesDelDesarrollo.length,
    conteo: conteoPorEstado(lotesDelDesarrollo),
  };
}
