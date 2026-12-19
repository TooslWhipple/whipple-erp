import { FileChartColumn, Gauge, LayoutDashboard } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

export const manifiestoTablero: ManifiestoModulo = {
  id: "tablero",
  nombre: "Tablero",
  descripcion: "Indicadores de la empresa y reportes ejecutivos.",
  icono: Gauge,
  area: "Dirección y analítica",
  esencial: true,
  requiere: [],
  soluciones: ["tablero-ejecutivo"],
  navegacion: [
    {
      ruta: "/tablero",
      etiqueta: "Tablero",
      icono: LayoutDashboard,
      permiso: "tablero.tablero.ver",
      solucion: "tablero-ejecutivo",
    },
    {
      ruta: "/reportes",
      etiqueta: "Reportes",
      icono: FileChartColumn,
      permiso: "tablero.reportes.ver",
      solucion: "tablero-ejecutivo",
    },
  ],
  recursos: [
    { id: "tablero", etiqueta: "Tablero", acciones: ["ver"] },
    { id: "reportes", etiqueta: "Reportes", acciones: ["ver", "exportar"] },
  ],
};
