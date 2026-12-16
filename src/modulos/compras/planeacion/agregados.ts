import type { Planeacion, TarjetaDeProveedor } from "../dominio/mrp";

/*
 * Agregados de la Planeación MRP (capturas `p15-2` y `p05-3`): el banner de
 * riesgo de abasto y las tarjetas de indicadores. Las reglas viven en
 * `dominio/mrp.ts`.
 */

/** Los proveedores en nivel crítico: los del banner «Riesgo de abasto». */
export function proveedoresCriticos(
  tarjetas: readonly TarjetaDeProveedor[],
): TarjetaDeProveedor[] {
  return tarjetas.filter((t) => t.nivel === "CRITICO");
}

/** Proveedores evaluados, productos críticos, productos en riesgo y productos sin proveedor. */
export function indicadoresDePlaneacion(planeacion: Planeacion): {
  proveedores: number;
  criticos: number;
  enRiesgo: number;
  sinProveedor: number;
} {
  const productos = planeacion.tarjetas.flatMap((t) => t.productos);
  return {
    proveedores: planeacion.tarjetas.length,
    criticos: productos.filter((p) => p.nivel === "CRITICO").length,
    enRiesgo: productos.filter((p) => p.nivel === "EN_RIESGO").length,
    sinProveedor: planeacion.sinProveedor,
  };
}
