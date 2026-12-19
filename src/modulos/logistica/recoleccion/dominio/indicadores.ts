import { redondearCentavos, sumar } from "@/nucleo/dinero";
import {
  finDeMes,
  inicioDeMes,
  mesDe,
  mesesDelPeriodo,
  sumarMeses,
} from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { TIPO_DE_RESIDUO, co2eDe } from "./residuos";
import type { ClasificacionDeResiduo, IdResiduo, ServicioDeRecoleccion } from "./tipos";

/*
 * Indicadores del mes de un cliente generador (decisión 8). Todo es puro y
 * recibe los servicios de un solo cliente; un servicio cuenta en el mes de su
 * hito `RECOLECTADO`, así que uno sin recolectar o cancelado no pesa. El mes
 * es "AAAA-MM", como lo da `mesDe`.
 */

/** La fecha de su hito `RECOLECTADO`; `undefined` si no lo tiene. */
export function fechaDeRecoleccion(
  servicio: ServicioDeRecoleccion,
): FechaISO | undefined {
  return servicio.hitos.find((h) => h.estado === "RECOLECTADO")?.momento.slice(0, 10);
}

/** Kilos pesados del servicio. */
export function kgDeServicio(servicio: Pick<ServicioDeRecoleccion, "partidas">): number {
  return sumar(servicio.partidas.map((p) => p.kg));
}

interface Recoleccion {
  servicio: ServicioDeRecoleccion;
  fecha: FechaISO;
}

/** Los servicios con hito `RECOLECTADO` y su fecha, por fecha y folio. */
function recolecciones(servicios: readonly ServicioDeRecoleccion[]): Recoleccion[] {
  return servicios
    .flatMap((servicio) => {
      const fecha = fechaDeRecoleccion(servicio);
      return fecha === undefined ? [] : [{ servicio, fecha }];
    })
    .sort(
      (a, b) =>
        a.fecha.localeCompare(b.fecha) ||
        a.servicio.folio.localeCompare(b.servicio.folio),
    );
}

function recoleccionesDelMes(
  servicios: readonly ServicioDeRecoleccion[],
  mes: string,
): Recoleccion[] {
  return recolecciones(servicios).filter((r) => mesDe(r.fecha) === mes);
}

/** Los servicios recolectados en el mes, por fecha de recolección y folio. */
export function serviciosRecolectadosDelMes(
  servicios: readonly ServicioDeRecoleccion[],
  mes: string,
): ServicioDeRecoleccion[] {
  return recoleccionesDelMes(servicios, mes).map((r) => r.servicio);
}

/** Kilos recolectados del primer día del mes de `hasta` hasta `hasta`, inclusive. */
function kgHasta(servicios: readonly ServicioDeRecoleccion[], hasta: FechaISO): number {
  const desde = inicioDeMes(hasta);
  return sumar(
    recolecciones(servicios)
      .filter((r) => r.fecha >= desde && r.fecha <= hasta)
      .map((r) => kgDeServicio(r.servicio)),
  );
}

export interface IndicadoresDelMes {
  kg: number;
  toneladas: number;
  co2eKg: number;
  /** Fracción (0.03 es 3 %); `undefined` si el mes anterior no tiene kilos. */
  variacion: number | undefined;
}

/**
 * Kilos, toneladas y CO2e del mes, y la variación contra el mes anterior: el
 * mes de `hoy` se compara hasta el día de `hoy` contra el mes anterior hasta
 * ese día (o su último día, con `sumarMeses`); un mes cerrado, completo contra
 * el anterior completo.
 */
export function indicadoresDelMes(
  servicios: readonly ServicioDeRecoleccion[],
  mes: string,
  hoy: FechaISO,
): IndicadoresDelMes {
  const delMes = serviciosRecolectadosDelMes(servicios, mes);
  const kg = sumar(delMes.map(kgDeServicio));
  const primerDia = `${mes}-01`;
  const enCurso = mes === mesDe(hoy);
  const corteActual = enCurso ? hoy : finDeMes(primerDia);
  const corteAnterior = enCurso
    ? sumarMeses(hoy, -1)
    : finDeMes(sumarMeses(primerDia, -1));
  const kgAnterior = kgHasta(servicios, corteAnterior);
  const kgComparable = kgHasta(servicios, corteActual);
  return {
    kg,
    toneladas: redondearCentavos(kg / 1000),
    co2eKg: co2eDe(delMes.flatMap((s) => s.partidas)),
    variacion: kgAnterior === 0 ? undefined : (kgComparable - kgAnterior) / kgAnterior,
  };
}

export type PuntoAcumulado = { fecha: FechaISO; kg: number };

/** Un punto por día con recolección, con los kilos acumulados del mes. */
export function acumuladoPorDia(
  servicios: readonly ServicioDeRecoleccion[],
  mes: string,
): PuntoAcumulado[] {
  const puntos: PuntoAcumulado[] = [];
  let acumulado = 0;
  for (const { servicio, fecha } of recoleccionesDelMes(servicios, mes)) {
    acumulado = sumar([acumulado, kgDeServicio(servicio)]);
    const ultimo = puntos.at(-1);
    if (ultimo && ultimo.fecha === fecha) {
      ultimo.kg = acumulado;
    } else {
      puntos.push({ fecha, kg: acumulado });
    }
  }
  return puntos;
}

export type BarraDelDia = { fecha: FechaISO; manejoEspecial: number; peligrosos: number };

/** Kilos de manejo especial y de peligrosos de cada día con recolección. */
export function barrasPorDia(
  servicios: readonly ServicioDeRecoleccion[],
  mes: string,
): BarraDelDia[] {
  const porDia = new Map<FechaISO, BarraDelDia>();
  for (const { servicio, fecha } of recoleccionesDelMes(servicios, mes)) {
    const barra = porDia.get(fecha) ?? { fecha, manejoEspecial: 0, peligrosos: 0 };
    for (const partida of servicio.partidas) {
      if (TIPO_DE_RESIDUO[partida.tipo].clasificacion === "PELIGROSO") {
        barra.peligrosos = sumar([barra.peligrosos, partida.kg]);
      } else {
        barra.manejoEspecial = sumar([barra.manejoEspecial, partida.kg]);
      }
    }
    porDia.set(fecha, barra);
  }
  return [...porDia.values()];
}

export type KgDeTipo = { tipo: IdResiduo; kg: number; co2eKg: number };

/** Kilos y CO2e de cada tipo de una clasificación en el mes, de más a menos; solo los que tienen kilos. */
export function distribucionPorTipo(
  servicios: readonly ServicioDeRecoleccion[],
  mes: string,
  clasificacion: ClasificacionDeResiduo,
): KgDeTipo[] {
  const kgPorTipo = new Map<IdResiduo, number>();
  for (const servicio of serviciosRecolectadosDelMes(servicios, mes)) {
    for (const partida of servicio.partidas) {
      if (TIPO_DE_RESIDUO[partida.tipo].clasificacion !== clasificacion) continue;
      kgPorTipo.set(partida.tipo, sumar([kgPorTipo.get(partida.tipo) ?? 0, partida.kg]));
    }
  }
  return [...kgPorTipo.entries()]
    .filter(([, kg]) => kg > 0)
    .map(([tipo, kg]) => ({ tipo, kg, co2eKg: co2eDe([{ tipo, kg }]) }))
    .sort((a, b) => b.kg - a.kg || a.tipo.localeCompare(b.tipo));
}

/**
 * Los meses del selector, del primer mes con recolecciones al mes de `hoy`;
 * sin recolecciones, solo el mes de `hoy`.
 */
export function mesesDisponibles(
  servicios: readonly ServicioDeRecoleccion[],
  hoy: FechaISO,
): string[] {
  const actual = mesDe(hoy);
  const [primera] = recolecciones(servicios);
  const primero =
    primera && mesDe(primera.fecha) < actual ? mesDe(primera.fecha) : actual;
  return mesesDelPeriodo(`${primero}-01`, hoy);
}
