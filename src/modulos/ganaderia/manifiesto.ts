import { Beef, ChartLine, Wheat } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

/*
 * Ganadería (sub-plan 19 del catálogo 88, C9.2): engorda en corrales con la
 * curva proyectada contra la real, el recálculo al reimplante, el margen
 * proyectado y la alimentación contra lo normal. No requiere módulos ni lee
 * otros. Solo importa tipos e iconos; las alertas se cargan con `import()`
 * (C1.10). El sub-plan 19b suma el simulador de compra y el cierre de ciclo
 * con un aporte.
 */
export const manifiestoGanaderia: ManifiestoModulo = {
  id: "ganaderia",
  nombre: "Ganadería",
  descripcion:
    "Engorda en corrales: curva proyectada contra real, reimplante, margen proyectado y alimentación contra lo normal.",
  icono: Beef,
  area: "Operación especializada",
  esencial: false,
  requiere: [],
  soluciones: ["proyeccion-y-reimplante", "alimentacion"],
  navegacion: [
    {
      ruta: "/ganaderia/corrales",
      etiqueta: "Corrales y proyección",
      icono: ChartLine,
      permiso: "ganaderia.corrales.ver",
      solucion: "proyeccion-y-reimplante",
    },
    {
      ruta: "/ganaderia/alimentacion",
      etiqueta: "Alimentación",
      icono: Wheat,
      permiso: "ganaderia.alimentacion.ver",
      solucion: "alimentacion",
    },
  ],
  recursos: [
    { id: "corrales", etiqueta: "Corrales", acciones: ["ver", "pesar"] },
    { id: "alimentacion", etiqueta: "Alimentación", acciones: ["ver", "registrar"] },
  ],
  alertas: async () => (await import("./alertas")).alertasDeGanaderia(),
};
