import { Recycle } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Rutas de recolección (sub-plan 11c del catálogo 88): el ERP ambiental del
 * cliente generador, sumado al módulo `logistica` sin editar su manifiesto
 * (C1.3). Solo importa tipos e iconos; la tarea diaria se carga con
 * `import()` (C1.10). Sin alertas ni autorizaciones.
 */
export const aporteRecoleccion: AporteDeModulo = {
  modulo: "logistica",
  soluciones: ["rutas-de-recoleccion"],
  navegacion: [
    {
      ruta: "/logistica/recoleccion",
      etiqueta: "Recolección de residuos",
      icono: Recycle,
      permiso: "logistica.recoleccion.ver",
      solucion: "rutas-de-recoleccion",
    },
  ],
  recursos: [
    {
      id: "recoleccion",
      etiqueta: "Recolección de residuos",
      acciones: ["ver", "crear", "operar", "cancelar"],
    },
  ],
  tareas: async () => (await import("./recoleccion/tareas")).tareasDeRecoleccion(),
};
