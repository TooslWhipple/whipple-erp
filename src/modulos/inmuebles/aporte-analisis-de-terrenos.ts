import { MapPinned } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Análisis de terrenos contra geocercas (sub-plan 21d del catálogo 88), sumado
 * a `inmuebles` sin editar su manifiesto (C1.3). Cuelga de `terrenos-y-lotes`,
 * que ya declara el aporte de comercialización, y usa el permiso de ver
 * terrenos que ya tienen los roles: no agrega recursos ni soluciones.
 */
export const aporteAnalisisDeTerrenos: AporteDeModulo = {
  modulo: "inmuebles",
  navegacion: [
    {
      ruta: "/inmuebles/analisis-de-terrenos",
      etiqueta: "Análisis de terrenos",
      icono: MapPinned,
      permiso: "inmuebles.terrenos.ver",
      solucion: "terrenos-y-lotes",
    },
  ],
};
