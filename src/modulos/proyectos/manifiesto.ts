import { FolderKanban } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

export const manifiestoProyectos: ManifiestoModulo = {
  id: "proyectos",
  nombre: "Proyectos",
  descripcion: "Obras y proyectos con su cliente, presupuesto y rentabilidad.",
  icono: FolderKanban,
  area: "Proyectos y obra",
  esencial: false,
  requiere: ["catalogos"],
  soluciones: ["proyectos-y-presupuesto"],
  navegacion: [
    {
      ruta: "/proyectos",
      etiqueta: "Proyectos",
      icono: FolderKanban,
      permiso: "proyectos.proyectos.ver",
      solucion: "proyectos-y-presupuesto",
    },
  ],
  recursos: [
    {
      id: "proyectos",
      etiqueta: "Proyectos",
      acciones: ["ver", "crear", "editar", "eliminar"],
    },
  ],
};
