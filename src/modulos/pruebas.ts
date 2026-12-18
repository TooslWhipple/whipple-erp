import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { solucionDe, type IdSolucion } from "@/nucleo/modulos/soluciones";
import type { AporteDeModulo, ManifiestoModulo } from "@/nucleo/modulos/tipos";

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

/** Las 32 soluciones de la oleada 3, en el orden de C8.1. */
export const SOLUCIONES_OLEADA_3: readonly IdSolucion[] = [
  // 11 rutas y logística con mapa
  "planeador-de-rutas",
  "ruta-del-dia",
  "logistica-con-mapa",
  // 11b app de campo
  "app-de-reparto",
  "reparto-con-aviso",
  "app-de-asesores",
  // 11c rutas de recolección
  "rutas-de-recoleccion",
  // 12 operación de plazas
  "cobranza-de-rentas",
  // 12b espacios y portal del cliente
  "plano-de-espacios",
  "alta-de-espacio",
  "recepcion-y-check-in",
  "app-del-cliente",
  // 13 comercial
  "cotizador",
  "solicitudes-de-descuento",
  "promociones",
  "programa-de-puntos",
  // 13b licitaciones y contratos
  "licitaciones-y-contratos",
  // 14 punto de venta
  "cajas",
  "pos-con-bascula",
  "punto-de-venta-rapido",
  "balanceo-entre-tiendas",
  // 15 comercio exterior
  "embarques",
  "expedientes-aduanales",
  "costos-logisticos",
  // 16 servicios
  "expediente-por-servicio",
  "servicios-activos",
  "riesgo-economico",
  "eficiencia-semanal",
  // 16b personal y capacitación
  "personal-y-capacitacion",
  // 17 dirección y analítica
  "tablero-operativo",
  "tablero-por-sucursal",
  "reportes-programados",
];

/** Las 12 soluciones de la oleada 4, en el orden de C9.1. */
export const SOLUCIONES_OLEADA_4: readonly IdSolucion[] = [
  // 18 copilotos de operación, abasto y ventas
  "copiloto-operacion",
  "copiloto-abasto",
  "copiloto-comercial",
  // 18b gestión fiscal y centro de inteligencia
  "gestion-fiscal",
  "centro-de-inteligencia",
  // 19 ganadería: corrales y alimentación
  "proyeccion-y-reimplante",
  "alimentacion",
  // 19b ganadería: compra y cierre
  "simulador-de-compra",
  "cierre-de-ciclo",
  // 20 portal de inversionistas
  "portal-de-inversionistas",
  // 20b app de salud
  "app-de-salud",
  // 20c sincronización con ERP externo
  "sincronizacion-erp-externo",
];

/**
 * Lo que está mal en la declaración de `ids`: no están en las `soluciones` de
 * su módulo, un aporte las declara en otro módulo, o no las declara ningún
 * aporte y tampoco están en `porManifiesto`. Vacío si todo está bien.
 */
export function problemasDeDeclaracion(
  ids: readonly IdSolucion[],
  modulos: readonly ManifiestoModulo[],
  aportes: readonly AporteDeModulo[],
  porManifiesto: readonly IdSolucion[] = [],
): string[] {
  return ids.flatMap((id) => {
    const { modulo } = solucionDe(id);
    const problemas: string[] = [];
    if (!modulos.find((m) => m.id === modulo)?.soluciones.includes(id)) {
      problemas.push(`${id}: no está en las soluciones de ${modulo}`);
    }
    const declarantes = aportes.filter((a) => a.soluciones?.includes(id));
    for (const ajeno of declarantes.filter((a) => a.modulo !== modulo)) {
      problemas.push(`${id}: un aporte la declara en ${ajeno.modulo}, no en ${modulo}`);
    }
    if (declarantes.length === 0 && !porManifiesto.includes(id)) {
      problemas.push(`${id}: ningún aporte la declara y no entra por manifiesto`);
    }
    return problemas;
  });
}

const RAIZ_DEL_PROYECTO = fileURLToPath(new URL("../../", import.meta.url));

/** Los archivos .ts y .tsx de `src/` (sin pruebas), con su ruta relativa y su texto. */
export function fuentesDelProyecto(): { ruta: string; texto: string }[] {
  return readdirSync(join(RAIZ_DEL_PROYECTO, "src"), {
    recursive: true,
    encoding: "utf8",
  })
    .filter((ruta) => /\.tsx?$/.test(ruta) && !/\.test\.tsx?$/.test(ruta))
    .map((ruta) => {
      const relativa = `src/${ruta.split("\\").join("/")}`;
      return {
        ruta: relativa,
        texto: readFileSync(join(RAIZ_DEL_PROYECTO, relativa), "utf8"),
      };
    });
}
