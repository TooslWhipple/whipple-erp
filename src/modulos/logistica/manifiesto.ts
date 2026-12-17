import { Navigation, Radar, Route, Truck } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

import { TIPO_AUTORIZACION_GASOLINA } from "./datos/demo";

/*
 * Logística (sub-plan 11 del catálogo 88, C8.2): planeador de rutas, ruta del
 * día del vendedor y monitor de unidades. Solo importa de forma estática los
 * datos planos de `demo.ts`; las alertas se cargan con `import()` (C1.10). No
 * requiere ningún módulo: usa las API de ventas, mapas y catálogos sin
 * requerirlas, como `mapas`. La app de campo (11b) y las rutas de recolección
 * (11c) suman sus pantallas con aportes.
 */
export const manifiestoLogistica: ManifiestoModulo = {
  id: "logistica",
  nombre: "Logística",
  descripcion:
    "Planeador visual de rutas de asesores y reparto, ruta del día del vendedor con su gasolina y monitor de las unidades en la calle.",
  icono: Truck,
  area: "Campo y logística",
  esencial: false,
  requiere: [],
  soluciones: ["planeador-de-rutas", "ruta-del-dia", "logistica-con-mapa"],
  navegacion: [
    {
      ruta: "/logistica/planeador",
      etiqueta: "Planeador de rutas",
      icono: Route,
      permiso: "logistica.planeador.ver",
      solucion: "planeador-de-rutas",
    },
    {
      ruta: "/logistica/ruta-del-dia",
      etiqueta: "Ruta del día",
      icono: Navigation,
      permiso: "logistica.ruta-del-dia.ver",
      solucion: "ruta-del-dia",
    },
    {
      ruta: "/logistica/monitor",
      etiqueta: "Monitor de unidades",
      icono: Radar,
      permiso: "logistica.monitor.ver",
      solucion: "logistica-con-mapa",
    },
  ],
  recursos: [
    {
      id: "planeador",
      etiqueta: "Planeador de rutas",
      acciones: ["ver", "crear", "parametros"],
    },
    {
      id: "ruta-del-dia",
      etiqueta: "Ruta del día",
      acciones: ["ver", "registrar", "solicitar"],
    },
    { id: "monitor", etiqueta: "Monitor de unidades", acciones: ["ver"] },
    { id: "gasolina", etiqueta: "Gasolina adicional", acciones: ["ver", "autorizar"] },
  ],
  alertas: async () => (await import("./alertas")).alertasDeLogistica(),
  tiposAutorizacion: {
    [TIPO_AUTORIZACION_GASOLINA]: "Gasolina adicional",
  },
};
