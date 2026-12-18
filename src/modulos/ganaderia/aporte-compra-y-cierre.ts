import { Calculator, ClipboardCheck } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Compra y cierre de ganadería (sub-plan 19b del catálogo 88, C9.3): el
 * simulador de compra y el cierre de ciclo, sumados al módulo `ganaderia` sin
 * editar su manifiesto (C1.3). Solo importa tipos e iconos (C1.10).
 */
export const aporteCompraYCierre: AporteDeModulo = {
  modulo: "ganaderia",
  soluciones: ["simulador-de-compra", "cierre-de-ciclo"],
  navegacion: [
    {
      ruta: "/ganaderia/simulador",
      etiqueta: "Simulador de compra",
      icono: Calculator,
      permiso: "ganaderia.simulador.ver",
      solucion: "simulador-de-compra",
    },
    {
      ruta: "/ganaderia/cierre",
      etiqueta: "Cierre de ciclo",
      icono: ClipboardCheck,
      permiso: "ganaderia.cierre.ver",
      solucion: "cierre-de-ciclo",
    },
  ],
  recursos: [
    { id: "simulador", etiqueta: "Simulador de compra", acciones: ["ver"] },
    { id: "cierre", etiqueta: "Cierre de ciclo", acciones: ["ver", "cerrar"] },
  ],
};
