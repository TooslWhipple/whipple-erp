import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { MODULOS } from "@/modulos/registro";

/*
 * Red de integración del catálogo (decisión 6 del sub-plan): comprueba en disco
 * que cada pantalla del menú y cada ruta de detalle del contrato C3 tienen su
 * página, y que cada módulo con API pública tiene su `index.ts`.
 */

const RAIZ_ERP = fileURLToPath(new URL("../../app/(erp)/", import.meta.url));
const RAIZ_MODULOS = fileURLToPath(new URL("../", import.meta.url));

/** Rutas de detalle del contrato C3: los manifiestos no las traen. */
const RUTAS_DE_DETALLE = [
  "/proyectos/[proyectoId]",
  "/obra/[proyectoId]",
  "/mis-licitaciones/[licitacionId]",
  "/ventas/cotizaciones/[cotizacionId]",
  "/ventas/facturas/[facturaId]",
  "/compras/ordenes/[ordenId]",
  "/inmuebles/plazas/[plazaId]",
  "/inmuebles/cotizaciones/nueva",
  "/inmuebles/cotizaciones/[folio]",
  "/inmuebles/contratos/[folio]",
  "/inmuebles/terrenos/[desarrolloId]",
  "/catalogos/cliente-360/[clienteId]",
];

/** Módulos que exportan API pública para otros (contrato C6). */
const MODULOS_CON_API = [
  "catalogos",
  "proyectos",
  "finanzas",
  "obra",
  "ventas",
  "compras",
  "inventario",
  "contabilidad",
  "inmuebles",
  "tablero",
];

function paginaDe(ruta: string): string {
  return join(RAIZ_ERP, ...ruta.split("/").filter(Boolean), "page.tsx");
}

describe("integración del catálogo de módulos", () => {
  const rutasDelMenu = MODULOS.flatMap((modulo) =>
    modulo.navegacion.map((item) => item.ruta),
  );

  it("el menú tiene pantallas que revisar", () => {
    expect(rutasDelMenu.length).toBeGreaterThan(0);
  });

  it.each(rutasDelMenu)("la pantalla %s tiene su página", (ruta) => {
    expect(existsSync(paginaDe(ruta)), paginaDe(ruta)).toBe(true);
  });

  it.each(RUTAS_DE_DETALLE)("la ruta de detalle %s tiene su página", (ruta) => {
    expect(existsSync(paginaDe(ruta)), paginaDe(ruta)).toBe(true);
  });

  it.each(MODULOS_CON_API)("el módulo %s tiene su index.ts", (modulo) => {
    const indice = join(RAIZ_MODULOS, modulo, "index.ts");
    expect(existsSync(indice), indice).toBe(true);
  });
});
