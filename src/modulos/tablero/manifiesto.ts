import { FileChartColumn, Gauge, LayoutDashboard } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

export const manifiestoTablero: ManifiestoModulo = {
  id: "tablero",
  nombre: "Tablero",
  descripcion: "Indicadores de la empresa y reportes ejecutivos.",
  icono: Gauge,
  esencial: true,
  requiere: [],
  navegacion: [
    {
      ruta: "/tablero",
      etiqueta: "Tablero",
      icono: LayoutDashboard,
      permiso: "tablero.tablero.ver",
    },
    {
      ruta: "/reportes",
      etiqueta: "Reportes",
      icono: FileChartColumn,
      permiso: "tablero.reportes.ver",
    },
  ],
  recursos: [
    { id: "tablero", etiqueta: "Tablero", acciones: ["ver"] },
    { id: "reportes", etiqueta: "Reportes", acciones: ["ver", "exportar"] },
  ],
};
