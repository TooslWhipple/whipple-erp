import type { Producto } from "@/modulos/catalogos";

import {
  DIAS_REPONER,
  DIAS_SANA,
  OBJETIVO_COBERTURA_DIAS,
  combinarCobertura,
  type CoberturaCombinada,
  type CoberturaDeProducto,
} from "../dominio/cobertura";
import { FAMILIAS, FAMILIA_SIN_CLASIFICAR, familiaDeProducto } from "../dominio/familias";
import { partidasSugeridas } from "../dominio/reposicion";

/*
 * Cálculos de Inventario visual (captura `p21-3`, decisiones 11 y 25): la
 * matriz sucursal por familia con su fila de total, las tarjetas y la lista de
 * reposición sugerida. Reciben la cobertura ya calculada con el tránsito que
 * tenga quien llama; aquí no se sabe de compras.
 */

/** Quién mira: con alcance de sucursal solo su fila y sin total (decisión 11). */
export interface AlcanceDeMatriz {
  global: boolean;
  /** La sucursal del usuario; con alcance global no se usa. */
  sucursalId: string | null;
}

export interface FilaDeMatriz {
  sucursalId: string | null;
  nombre: string;
  /** Una celda por familia de `familias`; `null` si la sucursal no tiene nada de esa familia. */
  celdas: (CoberturaCombinada | null)[];
}

export interface MatrizDeCobertura {
  /** Las familias con consumo en alguna fila visible, en el orden de `FAMILIAS`. */
  familias: string[];
  filas: FilaDeMatriz[];
  /** Solo con alcance global. */
  total: FilaDeMatriz | null;
}

/** Las filas de cobertura que el usuario puede ver según su alcance. */
export function filasVisibles(
  filas: readonly CoberturaDeProducto[],
  alcance: AlcanceDeMatriz,
): CoberturaDeProducto[] {
  return alcance.global
    ? [...filas]
    : filas.filter((f) => f.sucursalId === alcance.sucursalId);
}

function familiaDe(
  productoId: string,
  productos: ReadonlyMap<string, Pick<Producto, "descripcion">>,
): string {
  const producto = productos.get(productoId);
  return producto ? familiaDeProducto(producto.descripcion) : FAMILIA_SIN_CLASIFICAR;
}

function fila(
  sucursalId: string | null,
  nombre: string,
  propias: readonly CoberturaDeProducto[],
  familias: readonly string[],
  productos: ReadonlyMap<string, Pick<Producto, "descripcion">>,
): FilaDeMatriz {
  return {
    sucursalId,
    nombre,
    celdas: familias.map((familia) => {
      const deLaFamilia = propias.filter(
        (f) => familiaDe(f.productoId, productos) === familia,
      );
      return deLaFamilia.length === 0 ? null : combinarCobertura(deLaFamilia);
    }),
  };
}

/**
 * La matriz: filas por sucursal (según el alcance), columnas por familia con
 * consumo y, con alcance global, la fila de total que suma las sucursales.
 */
export function matrizDeCobertura(
  filas: readonly CoberturaDeProducto[],
  productos: ReadonlyMap<string, Pick<Producto, "descripcion">>,
  sucursales: readonly { id: string; nombre: string }[],
  alcance: AlcanceDeMatriz,
): MatrizDeCobertura {
  const visibles = filasVisibles(filas, alcance);
  const conConsumo = new Set(
    visibles
      .filter((f) => f.consumoDiario > 0)
      .map((f) => familiaDe(f.productoId, productos)),
  );
  const familias = [...FAMILIAS, FAMILIA_SIN_CLASIFICAR].filter((f) => conConsumo.has(f));
  const enMatriz = sucursales.filter((s) => visibles.some((f) => f.sucursalId === s.id));
  return {
    familias,
    filas: enMatriz.map((s) =>
      fila(
        s.id,
        s.nombre,
        visibles.filter((f) => f.sucursalId === s.id),
        familias,
        productos,
      ),
    ),
    total: alcance.global ? fila(null, "Total", visibles, familias, productos) : null,
  };
}

/**
 * El subtítulo de la página. Sin Compras no hay tránsito que sumar, así que no
 * promete «lo que viene en camino»: la misma condición que decide el aviso.
 */
export function descripcionDeCobertura(conCompras: boolean): string {
  const cubre = conCompras ? "la existencia y lo que viene en camino" : "la existencia";
  return `Días de consumo que cubren ${cubre}, por sucursal y familia. Reponer: menos de ${DIAS_REPONER} días; sana: ${DIAS_SANA} días o más.`;
}

export interface TarjetasDeCobertura {
  /** Fracción de celdas con consumo (sucursal por familia) en nivel sano; `null` sin celdas. */
  familiasSanas: number | null;
  /** Productos por reponer (menos de `DIAS_REPONER` días de cobertura). */
  enRiesgo: number;
  /** Productos con consumo y sin existencia. */
  sinExistencia: number;
}

/** Las tarjetas de la decisión 11, sobre lo que el usuario puede ver. */
export function tarjetasDeCobertura(
  matriz: MatrizDeCobertura,
  visibles: readonly CoberturaDeProducto[],
): TarjetasDeCobertura {
  const celdas = matriz.filas
    .flatMap((f) => f.celdas)
    .filter((c): c is CoberturaCombinada => c !== null && c.consumoDiario > 0);
  return {
    familiasSanas:
      celdas.length === 0
        ? null
        : celdas.filter((c) => c.nivel === "SANA").length / celdas.length,
    enRiesgo: visibles.filter((f) => f.nivel === "REPONER").length,
    sinExistencia: visibles.filter((f) => f.consumoDiario > 0 && f.existencia <= 0)
      .length,
  };
}

export interface RenglonDeReposicion {
  productoId: string;
  descripcion: string;
  dias: number;
  /** Días sobre el objetivo de cobertura, de 0 a 1, para la barra. */
  avance: number;
  existencia: number;
  enTransito: number;
  sugerida: number;
  costoUnitario: number;
}

/** La reposición sugerida de una sucursal: lo que está por reponer, de lo menos a lo más cubierto. */
export function reposicionSugerida(
  filas: readonly CoberturaDeProducto[],
  sucursalId: string,
  productos: readonly Pick<Producto, "id" | "costo" | "descripcion">[],
): RenglonDeReposicion[] {
  const porProducto = new Map(
    filas.filter((f) => f.sucursalId === sucursalId).map((f) => [f.productoId, f]),
  );
  const descripcion = new Map(productos.map((p) => [p.id, p.descripcion]));
  return partidasSugeridas(filas, sucursalId, productos).map((partida) => {
    const cobertura = porProducto.get(partida.productoId);
    return {
      productoId: partida.productoId,
      descripcion: descripcion.get(partida.productoId) ?? partida.productoId,
      dias: partida.dias,
      avance: Math.min(1, Math.max(0, partida.dias / OBJETIVO_COBERTURA_DIAS)),
      existencia: cobertura?.existencia ?? 0,
      enTransito: cobertura?.enTransito ?? 0,
      sugerida: partida.cantidad,
      costoUnitario: partida.costoUnitario,
    };
  });
}
