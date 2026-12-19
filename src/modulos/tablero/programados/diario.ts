import type { TonoKpi } from "@/components/shared";
import { fraccionVencida } from "@/modulos/finanzas";
import { variacion } from "@/modulos/ventas";
import {
  formatFecha,
  formatMoneda,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { ContenidoDeCorreo } from "./dominio";

/*
 * Reporte diario de dirección (decisión 12 del sub-plan 17 del catálogo 88):
 * cuatro indicadores de la sucursal en turno y la venta de las últimas ocho
 * semanas. Cada cifra llega ya calculada por los índices de sus módulos; aquí
 * solo se comparan y se rotulan. Diseño propio, por validar con Allan.
 */

/** Semanas de la gráfica de venta. */
export const SEMANAS_DEL_DIARIO = 8;

/** Entregas a tiempo desde las que el indicador va en verde. */
export const META_ENTREGAS_A_TIEMPO = 0.9;

/** Cartera al corriente desde la que el indicador va en verde: 20 % vencido como mucho. */
export const META_CARTERA_AL_CORRIENTE = 0.8;

export const TEXTO_SIN_DATO = "Sin dato";

export interface VentaDeSemana {
  /** Lunes de la semana. */
  semana: FechaISO;
  total: number;
}

/** Lo que la lectura reúne; `null` es una fuente apagada. */
export interface EntradaDelDiario {
  /** Venta de los últimos siete días y de los siete anteriores. */
  ventas: { ultimaSemana: number; semanaAnterior: number } | null;
  semanas: readonly VentaDeSemana[] | null;
  /** De toda la empresa: `indicadoresDeReparto` suma todas las sucursales. */
  entregas: { entregas: number; aTiempo: number } | null;
  cotizacionesAbiertas: number | null;
  cartera: { saldo: number; vencido: number } | null;
}

export type ClaveDelDiario = "ventas" | "entregas" | "cotizaciones" | "cartera";

/** Un indicador del diario; a diferencia de los de `REPORTES`, admite «sin dato». */
export interface IndicadorDelDiario {
  clave: ClaveDelDiario;
  etiqueta: string;
  valor: number | null;
  texto: string;
  tono: TonoKpi;
}

export interface ResultadoDelDiario {
  indicadores: IndicadorDelDiario[];
  semanas: readonly VentaDeSemana[];
}

function porcentajeConSigno(fraccion: number): string {
  return `${fraccion > 0 ? "+" : ""}${formatPorcentaje(fraccion)}`;
}

function indicador(
  clave: ClaveDelDiario,
  etiqueta: string,
  valor: number | null,
  escribir: (valor: number) => string,
  tono: (valor: number) => TonoKpi,
): IndicadorDelDiario {
  return valor === null
    ? { clave, etiqueta, valor, texto: TEXTO_SIN_DATO, tono: "neutro" }
    : { clave, etiqueta, valor, texto: escribir(valor), tono: tono(valor) };
}

/** Variación de la venta contra la semana anterior; `null` sin venta anterior. */
function variacionSemanal(ventas: EntradaDelDiario["ventas"]): number | null {
  return ventas === null || ventas.semanaAnterior === 0
    ? null
    : variacion(ventas.ultimaSemana, ventas.semanaAnterior);
}

/** Los cuatro indicadores del diario y la serie semanal de la gráfica. */
export function reporteDiarioDeDireccion(entrada: EntradaDelDiario): ResultadoDelDiario {
  const { entregas, cartera } = entrada;
  const vencida = cartera === null ? undefined : fraccionVencida(cartera);
  return {
    indicadores: [
      indicador(
        "ventas",
        "Ventas vs semana pasada",
        variacionSemanal(entrada.ventas),
        porcentajeConSigno,
        (v) => (v >= 0 ? "positivo" : "peligro"),
      ),
      indicador(
        "entregas",
        "Entregas a tiempo (empresa)",
        entregas === null || entregas.entregas === 0
          ? null
          : entregas.aTiempo / entregas.entregas,
        (v) => formatPorcentaje(v),
        (v) => (v >= META_ENTREGAS_A_TIEMPO ? "positivo" : "alerta"),
      ),
      indicador(
        "cotizaciones",
        "Cotizaciones abiertas",
        entrada.cotizacionesAbiertas,
        formatNumero,
        () => "neutro",
      ),
      indicador(
        "cartera",
        "Cartera al corriente",
        vencida === undefined ? null : 1 - vencida,
        (v) => formatPorcentaje(v),
        (v) => (v >= META_CARTERA_AL_CORRIENTE ? "positivo" : "alerta"),
      ),
    ],
    semanas: entrada.semanas ?? [],
  };
}

/** El diario como contenido de correo: los indicadores y la venta de cada semana. */
export function contenidoDelDiario(resultado: ResultadoDelDiario): ContenidoDeCorreo {
  return {
    indicadores: resultado.indicadores.map((i) => ({
      etiqueta: i.etiqueta,
      texto: i.texto,
    })),
    filas: [...resultado.semanas]
      .reverse()
      .map((s) => `Semana del ${formatFecha(s.semana)}: ${formatMoneda(s.total)}`),
  };
}
