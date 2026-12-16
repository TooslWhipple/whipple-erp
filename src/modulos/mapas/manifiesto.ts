import { Map as IconoMapa, MapPinned } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

export const manifiestoMapas: ManifiestoModulo = {
  id: "mapas",
  nombre: "Mapas",
  descripcion:
    "Obras, bases y oficinas en el mapa, con el semáforo de avance de cada obra y zona.",
  icono: IconoMapa,
  area: "Campo y logística",
  esencial: false,
  requiere: [],
  soluciones: ["mapa-operativo"],
  navegacion: [
    {
      ruta: "/mapas/operativo",
      etiqueta: "Mapa operativo",
      icono: MapPinned,
      permiso: "mapas.operativo.ver",
      solucion: "mapa-operativo",
    },
  ],
  recursos: [
    { id: "operativo", etiqueta: "Mapa operativo", acciones: ["ver", "editar"] },
  ],
};
