import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

import { manifiestoAdministracion } from "./administracion/manifiesto";
import { manifiestoCatalogos } from "./catalogos/manifiesto";
import { manifiestoCompras } from "./compras/manifiesto";
import { manifiestoContabilidad } from "./contabilidad/manifiesto";
import { manifiestoFinanzas } from "./finanzas/manifiesto";
import { manifiestoInventario } from "./inventario/manifiesto";
import { manifiestoObra } from "./obra/manifiesto";
import { manifiestoProyectos } from "./proyectos/manifiesto";
import { manifiestoTablero } from "./tablero/manifiesto";
import { manifiestoVentas } from "./ventas/manifiesto";

/**
 * Solo para pruebas: los diez manifiestos originales, sin aportes. Las
 * pruebas que fijan resultados exactos los usan en lugar de `MODULOS`, que
 * crece con cada módulo nuevo.
 */
export const MODULOS_ORIGINALES: readonly ManifiestoModulo[] = [
  manifiestoTablero,
  manifiestoProyectos,
  manifiestoObra,
  manifiestoFinanzas,
  manifiestoVentas,
  manifiestoCompras,
  manifiestoInventario,
  manifiestoContabilidad,
  manifiestoCatalogos,
  manifiestoAdministracion,
];
