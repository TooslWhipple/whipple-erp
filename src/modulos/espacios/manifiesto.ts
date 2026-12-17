import { Armchair, Building2, ConciergeBell, LayoutGrid } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

/*
 * Espacios (sub-plan 12b del catálogo 88, C8.2): coworking de oficinas y
 * salas con su plano de disponibilidad, el alta de oficina con su contrato y
 * la recepción. No importa nada de otros módulos y no requiere ninguno: usa
 * las API de inmuebles, finanzas y catálogos sin requerirlas, como `mapas`.
 * La tarea de mensualidades se carga con `import()` (C1.10).
 */
export const manifiestoEspacios: ManifiestoModulo = {
  id: "espacios",
  nombre: "Espacios",
  descripcion:
    "Oficinas y salas por sede: plano de disponibilidad por piso, alta de oficina con su contrato y recepción de visitantes.",
  icono: Building2,
  area: "Inmobiliario y terrenos",
  esencial: false,
  requiere: [],
  soluciones: ["plano-de-espacios", "alta-de-espacio", "recepcion-y-check-in"],
  navegacion: [
    {
      ruta: "/espacios/plano",
      etiqueta: "Plano de disponibilidad",
      icono: LayoutGrid,
      permiso: "espacios.plano.ver",
      solucion: "plano-de-espacios",
    },
    {
      ruta: "/espacios/oficinas",
      etiqueta: "Alta de oficina y contrato",
      icono: Armchair,
      permiso: "espacios.oficinas.ver",
      solucion: "alta-de-espacio",
    },
    {
      ruta: "/espacios/recepcion",
      etiqueta: "Recepción y check-in",
      icono: ConciergeBell,
      permiso: "espacios.recepcion.ver",
      solucion: "recepcion-y-check-in",
    },
  ],
  recursos: [
    {
      id: "plano",
      etiqueta: "Plano de disponibilidad",
      acciones: ["ver", "apartar", "reservar"],
    },
    {
      id: "oficinas",
      etiqueta: "Oficinas y contratos",
      acciones: ["ver", "crear", "editar", "publicar", "contratar"],
    },
    { id: "recepcion", etiqueta: "Recepción y check-in", acciones: ["ver", "operar"] },
  ],
  tareas: async () => (await import("./tareas")).tareasDeEspacios(),
};
