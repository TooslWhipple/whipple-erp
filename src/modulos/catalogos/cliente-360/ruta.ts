/*
 * Rutas de Cliente 360 (sub-plan 08 del catálogo 88). Este archivo no importa
 * nada: es lo único de `cliente-360/` que sale por el índice de `catalogos`,
 * porque la ficha lee ventas, finanzas e inmuebles y no puede entrar al
 * índice sin cerrar un ciclo de módulos (C7).
 */

export const RUTA_CLIENTE_360 = "/catalogos/cliente-360";

/** La ficha de un cliente: `/catalogos/cliente-360/<id>`. */
export function rutaDeCliente360(clienteId: string): string {
  return `${RUTA_CLIENTE_360}/${clienteId}`;
}
