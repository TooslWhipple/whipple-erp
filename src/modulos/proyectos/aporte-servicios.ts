import { ClipboardList, FolderSearch, ShieldAlert } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Servicios contratados (sub-plan 16 del catálogo 88): servicios activos,
 * expediente por servicio y riesgo económico del equipo detenido, sumados al
 * módulo de proyectos sin editar su manifiesto (C1.3). Solo importa tipos e
 * iconos (C1.10).
 */
export const aporteServicios: AporteDeModulo = {
  modulo: "proyectos",
  soluciones: ["servicios-activos", "expediente-por-servicio", "riesgo-economico"],
  navegacion: [
    {
      ruta: "/proyectos/servicios",
      etiqueta: "Servicios activos",
      icono: ClipboardList,
      permiso: "proyectos.servicios.ver",
      solucion: "servicios-activos",
    },
    {
      ruta: "/proyectos/expedientes",
      etiqueta: "Expediente por servicio",
      icono: FolderSearch,
      permiso: "proyectos.expedientes.ver",
      solucion: "expediente-por-servicio",
    },
    {
      ruta: "/proyectos/riesgo",
      etiqueta: "Riesgo económico",
      icono: ShieldAlert,
      permiso: "proyectos.riesgo.ver",
      solucion: "riesgo-economico",
    },
  ],
  recursos: [
    { id: "servicios", etiqueta: "Servicios contratados", acciones: ["ver", "crear"] },
    {
      id: "expedientes",
      etiqueta: "Expedientes de servicio",
      acciones: ["ver", "editar"],
    },
    { id: "riesgo", etiqueta: "Riesgo económico", acciones: ["ver"] },
  ],
};
