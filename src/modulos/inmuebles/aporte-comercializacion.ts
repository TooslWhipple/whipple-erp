import { FileSignature, LandPlot, ScrollText } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

import { autorizacionesDemo } from "./comercializacion/datos/demo";
import { TIPO_EXCEPCION } from "./comercializacion/dominio/excepcion";

/*
 * Comercialización de locales y terrenos y lotes (sub-plan 05), sumados al
 * módulo `inmuebles` sin editar su manifiesto (C1.3). No declara recursos: el
 * manifiesto ya trae los ocho. Solo importa de forma estática los datos planos
 * de `demo.ts`; alertas y tareas se cargan con `import()` para no cerrar el
 * ciclo registro, aporte, servicios, autorizaciones y registro (C1.10).
 */
export const aporteComercializacion: AporteDeModulo = {
  modulo: "inmuebles",
  soluciones: ["erp-de-plazas", "terrenos-y-lotes"],
  navegacion: [
    {
      ruta: "/inmuebles/cotizaciones",
      etiqueta: "Cotizaciones de renta",
      icono: FileSignature,
      permiso: "inmuebles.cotizaciones.ver",
      solucion: "erp-de-plazas",
    },
    {
      ruta: "/inmuebles/contratos",
      etiqueta: "Contratos de renta",
      icono: ScrollText,
      permiso: "inmuebles.contratos.ver",
      solucion: "erp-de-plazas",
    },
    {
      ruta: "/inmuebles/terrenos",
      etiqueta: "Terrenos y lotes",
      icono: LandPlot,
      permiso: "inmuebles.terrenos.ver",
      solucion: "terrenos-y-lotes",
    },
  ],
  alertas: async () =>
    (await import("./comercializacion/alertas")).alertasDeComercializacion(),
  tareas: async () =>
    (await import("./comercializacion/tareas")).tareasDeComercializacion(),
  autorizacionesDemo,
  tiposAutorizacion: { [TIPO_EXCEPCION]: "Excepción de precio" },
};
