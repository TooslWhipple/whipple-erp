import type { Producto } from "@/modulos/catalogos";
import {
  cargoAProveedor,
  cargosDeProveedor,
  danosDeProveedor,
  estadoDeCargo,
  filtrarDanos,
  indiceDeDanos,
  type DanoDeMercancia,
  type PestanaDano,
} from "@/modulos/inventario";

import type { FilaDeDano, ResumenDeDanos } from "./tipos";

/*
 * Mercancía dañada del proveedor (decisiones 6 y 10 del sub-plan 10c, lógica
 * de `getDamagedProductsToCollect` de foly). Las pestañas, los cargos y su
 * estado son los del 10: aquí no se recalcula ninguno. Sin evidencia, almacén
 * ni quién registró el daño.
 */

/** Sus daños de la pestaña, del más reciente al más antiguo. */
export function filasDeDanos(
  danos: readonly DanoDeMercancia[],
  productos: readonly Pick<Producto, "id" | "clave" | "descripcion">[],
  proveedorId: string,
  pestana: PestanaDano,
): FilaDeDano[] {
  const porId = new Map(productos.map((p) => [p.id, p]));
  return filtrarDanos(danosDeProveedor(danos, proveedorId), pestana)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.folio.localeCompare(a.folio))
    .map((dano) => {
      const producto = porId.get(dano.productoId);
      return {
        id: dano.id,
        folio: dano.folio,
        fecha: dano.fecha,
        ...(producto ? { clave: producto.clave } : {}),
        producto: producto?.descripcion ?? "Producto fuera del catálogo",
        piezas: dano.cantidad,
        costoUnitario: dano.costoUnitario,
        tipo: dano.tipoDano,
        descripcion: dano.descripcion,
        disposicion: dano.disposicion,
        estatus: dano.estatus,
        cargo: cargoAProveedor(dano),
        estadoCargo: estadoDeCargo(dano),
      };
    });
}

/**
 * Piezas e importe de todo su historial (el índice del 10, sin cancelados) y,
 * de `cargosDeProveedor`, los registros y los cargos pendiente y descontado.
 */
export function resumenDeDanos(
  danos: readonly DanoDeMercancia[],
  proveedorId: string,
): ResumenDeDanos {
  const fechas = danosDeProveedor(danos, proveedorId)
    .map((dano) => dano.fecha)
    .sort();
  const cargos = cargosDeProveedor(danos, proveedorId);
  const indice =
    fechas.length > 0
      ? indiceDeDanos(danos, proveedorId, fechas[0], fechas[fechas.length - 1])
      : { piezas: 0, importe: 0 };
  return {
    registros: cargos.registros,
    piezas: indice.piezas,
    importe: indice.importe,
    cargoPendiente: cargos.pendiente,
    cargoDescontado: cargos.descontado,
  };
}
