import type { TonoChip } from "@/components/shared";
import { formatKilos, formatNumero } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import {
  consumoDelDia,
  consumosContraNormal,
  cumplimientoDeFases,
  faseActual,
  siguienteFase,
  sugerenciaDeCompra,
  type CumplimientoDeCambio,
  type DiaDeConsumo,
  type SugerenciaDePrecio,
} from "../dominio/alimentacion";
import { ETIQUETA_FASE, ETIQUETA_ZONA } from "../dominio/parametros";
import type {
  CicloDeEngorda,
  ClaseDeGanado,
  ConsumoDiario,
  Corral,
  FaseDeAlimentacion,
  ListaDePrecio,
  ZonaDeOrigen,
} from "../dominio/tipos";

/*
 * Lo que pinta «Alimentación» (paso 9 del sub-plan 19): el consumo de los
 * últimos 7 días contra lo normal, el cumplimiento de los cambios de fórmula
 * y las listas de precio con su sugerencia.
 */

const ZONAS: readonly ZonaDeOrigen[] = ["NORTE", "CENTRO", "BAJIO"];
const CLASES: readonly ClaseDeGanado[] = ["A", "B", "C"];

export interface DatosDeAlimentacion {
  ciclos: readonly CicloDeEngorda[];
  corrales: readonly Corral[];
  consumos: readonly ConsumoDiario[];
  listas: readonly ListaDePrecio[];
}

/** Un ciclo abierto con su corral y sus últimos días de consumo. */
export interface CicloDeAlimentacion {
  ciclo: CicloDeEngorda;
  corral: string;
  responsableDeTurno: string;
  /** "Corral 101-A · C-2026-0028". */
  etiqueta: string;
  dias: DiaDeConsumo[];
  conAtipicos: boolean;
  fase: FaseDeAlimentacion;
  siguiente: FaseDeAlimentacion | undefined;
  consumoDeHoy: ConsumoDiario | undefined;
}

/** Los ciclos abiertos por clave de corral, con su consumo contra lo normal. */
export function ciclosDeAlimentacion(
  datos: DatosDeAlimentacion,
  hoy: FechaISO,
): CicloDeAlimentacion[] {
  return datos.ciclos
    .filter((ciclo) => ciclo.estado === "ABIERTO")
    .map((ciclo): CicloDeAlimentacion => {
      const corral = datos.corrales.find((c) => c.id === ciclo.corralId);
      const clave = corral?.clave ?? ciclo.folio;
      const dias = consumosContraNormal(ciclo, datos.consumos, hoy);
      const fase = faseActual(ciclo);
      return {
        ciclo,
        corral: clave,
        responsableDeTurno: corral?.responsableDeTurno ?? "",
        etiqueta: `Corral ${clave} · ${ciclo.folio}`,
        dias,
        conAtipicos: dias.some((d) => d.atipico),
        fase,
        siguiente: siguienteFase(fase),
        consumoDeHoy: consumoDelDia(ciclo.id, datos.consumos, hoy),
      };
    })
    .sort((a, b) => (a.corral < b.corral ? -1 : a.corral > b.corral ? 1 : 0));
}

/** El ciclo que se elige al cargar: el primero con días atípicos o, si no hay, el primero. */
export function cicloElegidoAlCargar(
  ciclos: readonly CicloDeAlimentacion[],
): string | undefined {
  return (ciclos.find((c) => c.conAtipicos) ?? ciclos[0])?.ciclo.id;
}

/** Fila de la gráfica: un día atípico lleva su consumo en `atipico` y no en `real`; sin registro, ninguna. */
export type FilaDeConsumo = {
  dia: string;
  normal: number;
  real?: number;
  atipico?: number;
};

export function serieDeConsumo(dias: readonly DiaDeConsumo[]): FilaDeConsumo[] {
  return dias.map((d) => {
    const fila: FilaDeConsumo = { dia: d.etiqueta, normal: d.normal };
    if (d.real !== null) {
      if (d.atipico) fila.atipico = d.real;
      else fila.real = d.real;
    }
    return fila;
  });
}

/** "D7", "D7 y D8", "D7, D8 y D9". */
function enumerar(etiquetas: readonly string[]): string {
  if (etiquetas.length <= 1) return etiquetas.join("");
  return `${etiquetas.slice(0, -1).join(", ")} y ${etiquetas[etiquetas.length - 1]}`;
}

function rango(valores: readonly number[]): string {
  const minimo = Math.min(...valores);
  const maximo = Math.max(...valores);
  return minimo === maximo
    ? formatKilos(minimo)
    : `entre ${formatNumero(minimo)} y ${formatKilos(maximo)}`;
}

/**
 * El aviso de los días atípicos, con sus días y su consumo:
 * «Consumo atípico en D7 y D8: 12 kg por cabeza contra 10 kg de lo normal. ¿Por qué?».
 */
export function avisoDeAtipicos(dias: readonly DiaDeConsumo[]): string | undefined {
  const atipicos = dias.filter((d) => d.atipico && d.real !== null);
  if (atipicos.length === 0) return undefined;
  const reales = atipicos.flatMap((d) => (d.real === null ? [] : [d.real]));
  const normales = atipicos.map((d) => d.normal);
  const normal =
    Math.min(...normales) === Math.max(...normales)
      ? `${formatKilos(normales[0])} de lo normal`
      : "lo normal de su fase";
  return `Consumo atípico en ${enumerar(atipicos.map((d) => d.etiqueta))}: ${rango(
    reales,
  )} por cabeza contra ${normal}. ¿Por qué?`;
}

export interface FilaDeCumplimiento extends CumplimientoDeCambio {
  id: string;
  corral: string;
  folio: string;
  /** "Adaptación → desarrollo". */
  cambio: string;
}

/** "Adaptación → desarrollo" o "Desarrollo → finalización". */
function etiquetaDelCambio(fase: FaseDeAlimentacion): string {
  const anterior: FaseDeAlimentacion =
    fase === "FINALIZACION" ? "DESARROLLO" : "ADAPTACION";
  return `${ETIQUETA_FASE[anterior]} → ${ETIQUETA_FASE[fase].toLowerCase()}`;
}

const ORDEN_DE_TONO: Readonly<Record<TonoChip, number>> = {
  rojo: 0,
  ambar: 1,
  verde: 2,
  azul: 3,
  morado: 3,
  neutro: 3,
};

/** El cumplimiento de cambios de fórmula de los ciclos abiertos: primero los rojos, luego los ámbar. */
export function filasDeCumplimiento(
  ciclos: readonly CicloDeAlimentacion[],
  hoy: FechaISO,
): FilaDeCumplimiento[] {
  return ciclos
    .flatMap(({ ciclo, corral, responsableDeTurno }) =>
      cumplimientoDeFases(ciclo, responsableDeTurno, hoy).map(
        (c): FilaDeCumplimiento => ({
          ...c,
          id: `${ciclo.id}:${c.fase}`,
          corral,
          folio: ciclo.folio,
          cambio: etiquetaDelCambio(c.fase),
        }),
      ),
    )
    .sort(
      (a, b) =>
        ORDEN_DE_TONO[a.tono] - ORDEN_DE_TONO[b.tono] ||
        (a.corral < b.corral ? -1 : a.corral > b.corral ? 1 : 0),
    );
}

export interface FilaDeLista extends SugerenciaDePrecio {
  id: string;
  zona: string;
  clase: ClaseDeGanado;
}

/** Las listas de compra de la semana por zona y clase, con su sugerencia. */
export function filasDeListas(
  listas: readonly ListaDePrecio[],
  hoy: FechaISO,
): FilaDeLista[] {
  return ZONAS.flatMap((zona) =>
    CLASES.flatMap((clase) => {
      const sugerencia = sugerenciaDeCompra(listas, zona, clase, hoy);
      return sugerencia
        ? [{ ...sugerencia, id: `${zona}:${clase}`, zona: ETIQUETA_ZONA[zona], clase }]
        : [];
    }),
  );
}
