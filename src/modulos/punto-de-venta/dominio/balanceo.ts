import {
  OBJETIVO_COBERTURA_DIAS,
  claveDeTransito,
  redondearCantidad,
  type CoberturaDeProducto,
} from "@/modulos/inventario";

import type { TraspasoEntreSucursales } from "./tipos";

/*
 * Balanceo entre tiendas (decisión 15 del sub-plan 14; sin captura, diseño
 * propio, por validar con Allan). Sobre la cobertura de inventario por
 * sucursal: una tienda que debe reponer recibe de otra que tiene de sobra. Lo
 * que ya viene en camino (compras y traspasos) entra en la cobertura antes de
 * sugerir, para no mandar de más.
 */

/** Más de estos días de cobertura (o sin consumo) es exceso. */
export const DIAS_DE_EXCESO = 60;

export interface SugerenciaDeBalanceo {
  productoId: string;
  origenSucursalId: string;
  destinoSucursalId: string;
  /** Piezas enteras a mover. */
  cantidad: number;
  /** `null` sin consumo. */
  diasOrigen: number | null;
  diasDestino: number | null;
  existenciaOrigen: number;
  existenciaDestino: number;
  consumoOrigen: number;
  consumoDestino: number;
}

/** Lo enviado y no recibido, con la llave `claveDeTransito(destino, producto)`. */
export function enTransitoDeTraspasos(
  traspasos: readonly Pick<
    TraspasoEntreSucursales,
    "estado" | "sucursalDestinoId" | "productoId" | "cantidad"
  >[],
): Map<string, number> {
  const transito = new Map<string, number>();
  for (const traspaso of traspasos) {
    if (traspaso.estado !== "EN_TRANSITO") continue;
    const clave = claveDeTransito(traspaso.sucursalDestinoId, traspaso.productoId);
    transito.set(
      clave,
      redondearCantidad((transito.get(clave) ?? 0) + traspaso.cantidad),
    );
  }
  return transito;
}

/** Suma el tránsito de compras y el de traspasos por llave. */
export function combinarTransito(
  compras: ReadonlyMap<string, number>,
  traspasos: ReadonlyMap<string, number>,
): Map<string, number> {
  const combinado = new Map(compras);
  for (const [clave, cantidad] of traspasos) {
    combinado.set(clave, redondearCantidad((combinado.get(clave) ?? 0) + cantidad));
  }
  return combinado;
}

function tieneExceso(fila: CoberturaDeProducto): boolean {
  return fila.existencia > 0 && (fila.dias === null || fila.dias > DIAS_DE_EXCESO);
}

/** Lo que le sobra a la sucursal sobre su objetivo de cobertura, entero hacia abajo. */
function sobrante(fila: CoberturaDeProducto): number {
  return Math.max(
    0,
    Math.floor(
      redondearCantidad(fila.existencia - fila.consumoDiario * OBJETIVO_COBERTURA_DIAS),
    ),
  );
}

/**
 * Sugerencias de traspaso: por producto, cada sucursal que debe reponer
 * recibe de las que tienen exceso lo menor entre lo que le falta y lo que les
 * sobra, sin pasar de lo que hay en su almacén de mostrador (la cobertura
 * suma también los de obra). `existenciaDeMostrador` usa la llave
 * `claveDeTransito(sucursal, producto)`. De más a menos faltante.
 */
export function sugerenciasDeBalanceo(
  cobertura: readonly CoberturaDeProducto[],
  existenciaDeMostrador: ReadonlyMap<string, number>,
): SugerenciaDeBalanceo[] {
  const porProducto = new Map<string, CoberturaDeProducto[]>();
  for (const fila of cobertura) {
    porProducto.set(fila.productoId, [...(porProducto.get(fila.productoId) ?? []), fila]);
  }
  const sugerencias: { sugerencia: SugerenciaDeBalanceo; faltaDestino: number }[] = [];
  for (const [productoId, filas] of porProducto) {
    const origenes = filas
      .filter(tieneExceso)
      .map((fila) => ({
        fila,
        disponible: Math.min(
          sobrante(fila),
          Math.floor(
            existenciaDeMostrador.get(claveDeTransito(fila.sucursalId, productoId)) ?? 0,
          ),
        ),
      }))
      .sort((a, b) => b.disponible - a.disponible);
    const destinos = filas
      .filter((fila) => fila.nivel === "REPONER" && fila.sugerida > 0)
      .sort((a, b) => b.sugerida - a.sugerida);
    for (const destino of destinos) {
      let falta = destino.sugerida;
      for (const origen of origenes) {
        const cantidad = Math.min(falta, origen.disponible);
        if (cantidad <= 0) continue;
        sugerencias.push({
          sugerencia: {
            productoId,
            origenSucursalId: origen.fila.sucursalId,
            destinoSucursalId: destino.sucursalId,
            cantidad,
            diasOrigen: origen.fila.dias,
            diasDestino: destino.dias,
            existenciaOrigen: origen.fila.existencia,
            existenciaDestino: destino.existencia,
            consumoOrigen: origen.fila.consumoDiario,
            consumoDestino: destino.consumoDiario,
          },
          faltaDestino: destino.sugerida,
        });
        origen.disponible -= cantidad;
        falta -= cantidad;
      }
    }
  }
  return sugerencias
    .sort(
      (a, b) =>
        b.faltaDestino - a.faltaDestino ||
        a.sugerencia.productoId.localeCompare(b.sugerencia.productoId),
    )
    .map(({ sugerencia }) => sugerencia);
}
