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

/** Registro de módulos, en el orden del menú. Agregar un módulo es agregar su línea aquí. */
export const MODULOS: readonly ManifiestoModulo[] = [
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
