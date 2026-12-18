import type { TonoChip } from "@/components/shared";
import { diasEntre, lunesDeSemana, sumarDias } from "@/nucleo/fechas";
import { formatCantidad } from "@/nucleo/formato";
import { promedio } from "@/nucleo/numeros";
import type { FechaISO } from "@/nucleo/tipos";

import {
  CONSUMO_NORMAL_POR_FASE,
  DESVIO_ATIPICO,
  DIAS_DE_ADAPTACION,
  DIAS_DE_DESARROLLO,
} from "./parametros";
import type {
  CicloDeEngorda,
  ClaseDeGanado,
  ConsumoDiario,
  FaseDeAlimentacion,
  ListaDePrecio,
  TipoDeLista,
  ZonaDeOrigen,
} from "./tipos";

/*
 * Alimentación (decisión 6 del sub-plan 19, captura p25-2): consumo contra lo
 * normal de la fase, cumplimiento de los cambios de fórmula y listas de precio
 * semanales con su sugerencia. Los umbrales de las sugerencias son diseño
 * propio, por validar con Allan.
 */

/** Holgura para comparar fracciones sin el ruido de los flotantes. */
const EPSILON = 1e-9;

/** Días tarde hasta los que un cambio de fórmula es ámbar; más, rojo. */
const DIAS_DE_GRACIA = 3;

/** Una lista de compra que sube más de esto sobre su promedio sugiere negociar. */
const UMBRAL_DE_COMPRA_ARRIBA = 0.02;

/** Semanas anteriores contra las que se compara la lista de compra. */
const SEMANAS_DE_COMPRA = 6;

/** Un maíz que baja más de esto bajo su promedio abre una ventana de compra. */
const UMBRAL_DE_MAIZ_ABAJO = 0.03;

/** Semanas anteriores contra las que se compara el maíz. */
const SEMANAS_DE_MAIZ = 8;

/** Fase que el plan espera en un día del ciclo: adaptación hasta el 14, desarrollo hasta el 74. */
export function faseEsperada(dia: number): FaseDeAlimentacion {
  if (dia <= DIAS_DE_ADAPTACION) return "ADAPTACION";
  if (dia <= DIAS_DE_ADAPTACION + DIAS_DE_DESARROLLO) return "DESARROLLO";
  return "FINALIZACION";
}

/** Si un consumo se aparta de lo normal más que el desvío atípico (11.5 contra 10 no lo hace). */
export function esAtipico(real: number, normal: number): boolean {
  return Math.abs(real - normal) > DESVIO_ATIPICO * normal + EPSILON;
}

/** El consumo registrado de un ciclo en una fecha (el último, si hubiera dos). */
export function consumoDelDia(
  cicloId: string,
  consumos: readonly ConsumoDiario[],
  fecha: FechaISO,
): ConsumoDiario | undefined {
  return consumos.findLast((c) => c.cicloId === cicloId && c.fecha === fecha);
}

export interface DiaDeConsumo {
  fecha: FechaISO;
  dia: number;
  /** "D<día del ciclo>". */
  etiqueta: string;
  /** Kilos por cabeza registrados, o `null` sin registro. */
  real: number | null;
  normal: number;
  atipico: boolean;
}

/** Los últimos `dias` días del ciclo hasta hoy, sin bajar de su inicio, contra el normal de su fase. */
export function consumosContraNormal(
  ciclo: CicloDeEngorda,
  consumos: readonly ConsumoDiario[],
  hoy: FechaISO,
  dias = 7,
): DiaDeConsumo[] {
  const desdeVentana = sumarDias(hoy, -(dias - 1));
  const desde = desdeVentana < ciclo.inicio ? ciclo.inicio : desdeVentana;
  const filas: DiaDeConsumo[] = [];
  for (let fecha = desde; fecha <= hoy; fecha = sumarDias(fecha, 1)) {
    const dia = diasEntre(ciclo.inicio, fecha);
    const normal = CONSUMO_NORMAL_POR_FASE[faseEsperada(dia)];
    const real = consumoDelDia(ciclo.id, consumos, fecha)?.kgPorCabeza ?? null;
    filas.push({
      fecha,
      dia,
      etiqueta: `D${dia}`,
      real,
      normal,
      atipico: real !== null && esAtipico(real, normal),
    });
  }
  return filas;
}

export type EstadoDeCambio = "CAMBIO" | "TARDE" | "NO_CAMBIO";

export interface CumplimientoDeCambio {
  /** Fase a la que se cambia. */
  fase: FaseDeAlimentacion;
  fechaDelPlan: FechaISO;
  /** Días que el plan da a la fase anterior. */
  diasDelPlan: number;
  /** Días que pasó en la fase anterior, o los que van si sigue pendiente. */
  diasReales: number;
  hecho: boolean;
  estado: EstadoDeCambio;
  /** `diasReales − diasDelPlan`. */
  retraso: number;
  etiqueta: string;
  tono: TonoChip;
  responsable: string;
}

function evaluarCambio(
  fase: FaseDeAlimentacion,
  entrada: FechaISO,
  diasDelPlan: number,
  cambio: CicloDeEngorda["cambiosDeFase"][number] | undefined,
  responsableDeTurno: string,
  hoy: FechaISO,
): CumplimientoDeCambio | undefined {
  const diasReales = diasEntre(entrada, cambio ? cambio.fecha : hoy);
  const retraso = diasReales - diasDelPlan;
  const base = {
    fase,
    fechaDelPlan: sumarDias(entrada, diasDelPlan),
    diasDelPlan,
    diasReales,
    retraso,
  };
  const tarde = formatCantidad(retraso, "día tarde", "días tarde");
  if (cambio) {
    const comun = { ...base, hecho: true, responsable: cambio.responsable };
    if (retraso <= 0) {
      return { ...comun, estado: "CAMBIO", etiqueta: "Cambió", tono: "verde" };
    }
    return {
      ...comun,
      estado: "TARDE",
      etiqueta: tarde,
      tono: retraso > DIAS_DE_GRACIA ? "rojo" : "ambar",
    };
  }
  if (retraso <= 0) return undefined;
  const comun = { ...base, hecho: false, responsable: responsableDeTurno };
  if (retraso <= DIAS_DE_GRACIA) {
    return { ...comun, estado: "TARDE", etiqueta: tarde, tono: "ambar" };
  }
  return {
    ...comun,
    estado: "NO_CAMBIO",
    etiqueta: "No cambió · resp. turno",
    tono: "rojo",
  };
}

/**
 * Cumplimiento de los cambios de fórmula de un ciclo: uno por cada cambio ya
 * hecho o ya vencido. El cambio a finalización solo cuenta cuando ya se hizo
 * el de desarrollo, y se juzga por los días que pasó en desarrollo.
 */
export function cumplimientoDeFases(
  ciclo: CicloDeEngorda,
  responsableDeTurno: string,
  hoy: FechaISO,
): CumplimientoDeCambio[] {
  const aDesarrollo = ciclo.cambiosDeFase.find((c) => c.fase === "DESARROLLO");
  const primero = evaluarCambio(
    "DESARROLLO",
    ciclo.inicio,
    DIAS_DE_ADAPTACION,
    aDesarrollo,
    responsableDeTurno,
    hoy,
  );
  if (!aDesarrollo) return primero ? [primero] : [];
  const segundo = evaluarCambio(
    "FINALIZACION",
    aDesarrollo.fecha,
    DIAS_DE_DESARROLLO,
    ciclo.cambiosDeFase.find((c) => c.fase === "FINALIZACION"),
    responsableDeTurno,
    hoy,
  );
  return [primero, segundo].filter((c) => c !== undefined);
}

/** Fase en la que está un ciclo según sus cambios registrados. */
export function faseActual(
  ciclo: Pick<CicloDeEngorda, "cambiosDeFase">,
): FaseDeAlimentacion {
  if (ciclo.cambiosDeFase.some((c) => c.fase === "FINALIZACION")) return "FINALIZACION";
  if (ciclo.cambiosDeFase.some((c) => c.fase === "DESARROLLO")) return "DESARROLLO";
  return "ADAPTACION";
}

/** La fase que sigue a la actual, o `undefined` si ya está en finalización. */
export function siguienteFase(
  actual: FaseDeAlimentacion,
): FaseDeAlimentacion | undefined {
  if (actual === "ADAPTACION") return "DESARROLLO";
  if (actual === "DESARROLLO") return "FINALIZACION";
  return undefined;
}

/** Días de `desde` a `hasta`, ambos incluidos, sin consumo registrado del ciclo. */
export function diasSinConsumo(
  ciclo: Pick<CicloDeEngorda, "id">,
  consumos: readonly ConsumoDiario[],
  desde: FechaISO,
  hasta: FechaISO,
): number {
  let faltantes = 0;
  for (let fecha = desde; fecha <= hasta; fecha = sumarDias(fecha, 1)) {
    if (!consumoDelDia(ciclo.id, consumos, fecha)) faltantes += 1;
  }
  return faltantes;
}

export interface FiltroDeLista {
  tipo: TipoDeLista;
  zona?: ZonaDeOrigen;
  clase?: ClaseDeGanado;
}

function coincide(lista: ListaDePrecio, filtro: FiltroDeLista): boolean {
  return (
    lista.tipo === filtro.tipo &&
    (filtro.zona === undefined || lista.zona === filtro.zona) &&
    (filtro.clase === undefined || lista.clase === filtro.clase)
  );
}

/** La lista vigente en `fecha`: la de la semana más reciente no posterior que coincida. */
function listaVigente(
  listas: readonly ListaDePrecio[],
  filtro: FiltroDeLista,
  fecha: FechaISO,
): ListaDePrecio | undefined {
  let vigente: ListaDePrecio | undefined;
  for (const lista of listas) {
    if (coincide(lista, filtro) && lista.semana <= fecha) {
      if (!vigente || lista.semana > vigente.semana) vigente = lista;
    }
  }
  return vigente;
}

/** Precio por kilo vigente en `fecha` de las listas que coinciden en tipo y, si vienen, zona y clase. */
export function precioVigente(
  listas: readonly ListaDePrecio[],
  filtro: FiltroDeLista,
  fecha: FechaISO,
): number | undefined {
  return listaVigente(listas, filtro, fecha)?.precioPorKilo;
}

/**
 * El maíz con el que se calcula el margen de un cierre: el vigente a su fecha
 * o, si es anterior a todas las listas, el de la semana más antigua.
 */
export function maizDelCierre(listas: readonly ListaDePrecio[], fecha: FechaISO): number {
  const vigente = precioVigente(listas, { tipo: "MAIZ" }, fecha);
  if (vigente !== undefined) return vigente;
  const maices = listas.filter((l) => l.tipo === "MAIZ");
  const masAntigua = maices.reduce((a, b) => (b.semana < a.semana ? b : a), maices[0]);
  return masAntigua.precioPorKilo;
}

export interface SugerenciaDePrecio {
  /** Lunes de la semana del precio vigente. */
  semana: FechaISO;
  precio: number;
  /** Promedio de las semanas anteriores con lista, o `undefined` si no hay ninguna. */
  promedio?: number;
  /** Fracción del precio sobre el promedio (negativa si está abajo). */
  variacion?: number;
  sugerencia: string;
  /** Si la sugerencia pide actuar. */
  accion: boolean;
}

function comparar(
  listas: readonly ListaDePrecio[],
  filtro: FiltroDeLista,
  hoy: FechaISO,
  semanas: number,
): Omit<SugerenciaDePrecio, "sugerencia" | "accion"> | undefined {
  const vigente = listaVigente(listas, filtro, lunesDeSemana(hoy));
  if (!vigente) return undefined;
  const anteriores: number[] = [];
  for (let k = 1; k <= semanas; k += 1) {
    const semana = sumarDias(vigente.semana, -7 * k);
    const lista = listas.find((l) => coincide(l, filtro) && l.semana === semana);
    if (lista) anteriores.push(lista.precioPorKilo);
  }
  if (anteriores.length === 0) {
    return { semana: vigente.semana, precio: vigente.precioPorKilo };
  }
  const promedioAnterior = promedio(anteriores);
  return {
    semana: vigente.semana,
    precio: vigente.precioPorKilo,
    promedio: promedioAnterior,
    variacion: (vigente.precioPorKilo - promedioAnterior) / promedioAnterior,
  };
}

/** La lista de compra de la semana contra el promedio de las 6 anteriores: más de 2 % arriba, «Intentar bajar». */
export function sugerenciaDeCompra(
  listas: readonly ListaDePrecio[],
  zona: ZonaDeOrigen,
  clase: ClaseDeGanado,
  hoy: FechaISO,
): SugerenciaDePrecio | undefined {
  const base = comparar(listas, { tipo: "COMPRA", zona, clase }, hoy, SEMANAS_DE_COMPRA);
  if (!base) return undefined;
  const accion =
    base.variacion !== undefined && base.variacion > UMBRAL_DE_COMPRA_ARRIBA + EPSILON;
  return { ...base, accion, sugerencia: accion ? "Intentar bajar" : "Mantener" };
}

/** El maíz de la semana contra el promedio de las 8 anteriores: más de 3 % abajo abre una ventana de compra. */
export function sugerenciaDeMaiz(
  listas: readonly ListaDePrecio[],
  hoy: FechaISO,
): SugerenciaDePrecio | undefined {
  const base = comparar(listas, { tipo: "MAIZ" }, hoy, SEMANAS_DE_MAIZ);
  if (!base) return undefined;
  const accion =
    base.variacion !== undefined && base.variacion < -UMBRAL_DE_MAIZ_ABAJO - EPSILON;
  return {
    ...base,
    accion,
    sugerencia: accion ? "Ventana de compra sugerida" : "Esperar",
  };
}
