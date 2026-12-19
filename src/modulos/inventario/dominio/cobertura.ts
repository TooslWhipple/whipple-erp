import type { TonoChip } from "@/components/shared";
import type { Producto } from "@/modulos/catalogos";
import { sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { existencias, redondearCantidad } from "./existencias";
import type { MovimientoInventario } from "./tipos";

/*
 * Cobertura de inventario (decisión 9): cuántos días de consumo cubre lo que
 * hay más lo que viene en camino, y cuánto reponer. Un solo lugar para la
 * ventana, el objetivo y los cortes del semáforo; también lo usa la
 * Planeación MRP de compras (sub-plan 10b).
 */

/** Días de historial con que se mide el consumo: el que siembra inventario. */
export const VENTANA_CONSUMO_DIAS = 150;
/** Días que debe cubrir lo que se pide al reponer. */
export const OBJETIVO_COBERTURA_DIAS = 30;
/** Por debajo de estos días hay que reponer (corte deducido de la captura `p21-3`). */
export const DIAS_REPONER = 10;
/** Desde estos días la cobertura es sana (corte deducido de la captura `p21-3`). */
export const DIAS_SANA = 26;

export type NivelCobertura = "REPONER" | "VIGILAR" | "SANA" | "SIN_CONSUMO";

/** Los niveles con color en el semáforo: sin consumo no lleva uno. */
export type NivelSemaforoCobertura = Exclude<NivelCobertura, "SIN_CONSUMO">;

/** Los tres niveles del semáforo, de mejor a peor. */
export const NIVELES_SEMAFORO_COBERTURA: readonly NivelSemaforoCobertura[] = [
  "SANA",
  "VIGILAR",
  "REPONER",
];

export const ETIQUETA_NIVEL_COBERTURA: Readonly<Record<NivelCobertura, string>> = {
  SANA: "Sana",
  VIGILAR: "Vigilar",
  REPONER: "Reponer",
  SIN_CONSUMO: "Sin consumo",
};

export const TONO_NIVEL_COBERTURA: Readonly<Record<NivelCobertura, TonoChip>> = {
  SANA: "verde",
  VIGILAR: "ambar",
  REPONER: "rojo",
  SIN_CONSUMO: "neutro",
};

/** Cobertura de un producto en una sucursal. */
export interface CoberturaDeProducto {
  productoId: string;
  sucursalId: string;
  existencia: number;
  enTransito: number;
  consumoDiario: number;
  /** `null` sin consumo. */
  dias: number | null;
  nivel: NivelCobertura;
  sugerida: number;
}

/** Cobertura de varios productos juntos (una celda de la matriz o una fila de total). */
export interface CoberturaCombinada {
  existencia: number;
  enTransito: number;
  consumoDiario: number;
  dias: number | null;
  nivel: NivelCobertura;
  sugerida: number;
}

/**
 * Consumo: salida de origen `MANUAL` (a proyecto) o `VENTA` (venta de
 * mostrador). Traspasos y ajustes no lo son.
 */
export function esConsumo(movimiento: MovimientoInventario): boolean {
  return (
    movimiento.tipo === "SALIDA" &&
    (movimiento.origen === "MANUAL" || movimiento.origen === "VENTA")
  );
}

/** Primer día que cuenta en la ventana de consumo que termina hoy. */
function inicioDeVentana(hoy: FechaISO, ventanaDias: number): FechaISO {
  return sumarDias(hoy, -ventanaDias);
}

/**
 * Consumo diario de un producto: las piezas de sus salidas a proyecto de los
 * últimos `ventanaDias` días (hasta hoy) entre `ventanaDias`. Quien llama pasa
 * los movimientos del alcance que quiere medir (una sucursal, todas).
 */
export function consumoDiario(
  movimientos: readonly MovimientoInventario[],
  productoId: string,
  hoy: FechaISO,
  ventanaDias: number = VENTANA_CONSUMO_DIAS,
): number {
  const desde = inicioDeVentana(hoy, ventanaDias);
  const piezas = movimientos
    .filter(
      (m) =>
        m.productoId === productoId && esConsumo(m) && m.fecha >= desde && m.fecha <= hoy,
    )
    .reduce((suma, m) => suma + m.cantidad, 0);
  return piezas / ventanaDias;
}

/** Días que cubren la existencia y el tránsito al consumo diario; `null` sin consumo. */
export function coberturaEnDias(
  existencia: number,
  consumoDiario: number,
  enTransito = 0,
): number | null {
  if (consumoDiario <= 0) {
    return null;
  }
  return (existencia + enTransito) / consumoDiario;
}

/** Semáforo: reponer por debajo de 10 días, sana desde 26, vigilar entre los dos. */
export function nivelDeCobertura(dias: number | null): NivelCobertura {
  if (dias === null) return "SIN_CONSUMO";
  if (dias < DIAS_REPONER) return "REPONER";
  if (dias >= DIAS_SANA) return "SANA";
  return "VIGILAR";
}

/**
 * Lo que falta para cubrir `objetivoDias` de consumo con la existencia y el
 * tránsito: entero hacia arriba y nunca negativo.
 */
export function cantidadSugerida(
  existencia: number,
  consumoDiario: number,
  enTransito = 0,
  objetivoDias: number = OBJETIVO_COBERTURA_DIAS,
): number {
  const falta = redondearCantidad(consumoDiario * objetivoDias - existencia - enTransito);
  return Math.max(0, Math.ceil(falta));
}

/** Llave del mapa de tránsito: `"<sucursal>|<producto>"`. */
export function claveDeTransito(sucursalId: string, productoId: string): string {
  return `${sucursalId}|${productoId}`;
}

/**
 * Cobertura por sucursal y producto inventariable: la existencia suma todos
 * los almacenes de la sucursal, el consumo es el de la sucursal y el tránsito
 * lo pasa quien lo tenga (esta función no sabe de compras). Una fila por cada
 * par con existencia o consumo, ordenadas por sucursal y producto.
 */
export function coberturaPorSucursal(
  movimientos: readonly MovimientoInventario[],
  productos: readonly Pick<Producto, "id" | "inventariable">[],
  hoy: FechaISO,
  enTransito: ReadonlyMap<string, number> = new Map(),
): CoberturaDeProducto[] {
  const inventariables = new Set(
    productos.filter((p) => p.inventariable).map((p) => p.id),
  );
  const sucursalDeAlmacen = new Map(movimientos.map((m) => [m.almacenId, m.sucursalId]));
  const existenciaPorPar = new Map<string, number>();
  for (const existencia of existencias(movimientos.filter((m) => m.fecha <= hoy))) {
    const sucursalId = sucursalDeAlmacen.get(existencia.almacenId);
    if (sucursalId === undefined) continue;
    const clave = claveDeTransito(sucursalId, existencia.productoId);
    existenciaPorPar.set(
      clave,
      redondearCantidad((existenciaPorPar.get(clave) ?? 0) + existencia.cantidad),
    );
  }
  const desde = inicioDeVentana(hoy, VENTANA_CONSUMO_DIAS);
  const consumoPorPar = new Map<string, number>();
  for (const m of movimientos) {
    if (!esConsumo(m) || m.fecha < desde || m.fecha > hoy) continue;
    const clave = claveDeTransito(m.sucursalId, m.productoId);
    consumoPorPar.set(clave, (consumoPorPar.get(clave) ?? 0) + m.cantidad);
  }

  const claves = new Set([...existenciaPorPar.keys(), ...consumoPorPar.keys()]);
  const filas: CoberturaDeProducto[] = [];
  for (const clave of claves) {
    const [sucursalId, productoId] = clave.split("|");
    if (!inventariables.has(productoId)) continue;
    const existencia = Math.max(0, existenciaPorPar.get(clave) ?? 0);
    const consumo = (consumoPorPar.get(clave) ?? 0) / VENTANA_CONSUMO_DIAS;
    if (existencia <= 0 && consumo <= 0) continue;
    const transito = enTransito.get(clave) ?? 0;
    const dias = coberturaEnDias(existencia, consumo, transito);
    filas.push({
      productoId,
      sucursalId,
      existencia,
      enTransito: transito,
      consumoDiario: consumo,
      dias,
      nivel: nivelDeCobertura(dias),
      sugerida: cantidadSugerida(existencia, consumo, transito),
    });
  }
  return filas.sort((a, b) =>
    a.sucursalId === b.sucursalId
      ? a.productoId.localeCompare(b.productoId)
      : a.sucursalId.localeCompare(b.sucursalId),
  );
}

/**
 * Cobertura de varios productos juntos: suma existencia, tránsito y consumo y
 * de ahí saca los días y el nivel. Lo sugerido es la suma de lo sugerido por
 * producto, porque lo que sobra de uno no cubre a otro.
 */
export function combinarCobertura(
  filas: readonly CoberturaDeProducto[],
): CoberturaCombinada {
  const existencia = redondearCantidad(filas.reduce((s, f) => s + f.existencia, 0));
  const enTransito = redondearCantidad(filas.reduce((s, f) => s + f.enTransito, 0));
  const consumo = filas.reduce((s, f) => s + f.consumoDiario, 0);
  const dias = coberturaEnDias(existencia, consumo, enTransito);
  return {
    existencia,
    enTransito,
    consumoDiario: consumo,
    dias,
    nivel: nivelDeCobertura(dias),
    sugerida: filas.reduce((s, f) => s + f.sugerida, 0),
  };
}
