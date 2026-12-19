import { CalendarClock } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/** La pantalla «Tareas programadas», sumada al módulo de administración sin editar su manifiesto. */
export const aporteTareas: AporteDeModulo = {
  modulo: "administracion",
  navegacion: [
    {
      ruta: "/administracion/tareas",
      etiqueta: "Tareas programadas",
      icono: CalendarClock,
      permiso: "administracion.tareas.ver",
      solucion: "administracion-y-roles",
    },
  ],
  recursos: [
    {
      id: "tareas",
      etiqueta: "Tareas programadas",
      acciones: ["ver", "ejecutar"],
    },
  ],
};
