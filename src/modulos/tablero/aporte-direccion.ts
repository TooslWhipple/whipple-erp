import { Building2, ListTodo, MailCheck } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Dirección y analítica (sub-plan 17 del catálogo 88): tablero operativo,
 * tablero por sucursal y reportes programados, sumados al tablero sin editar
 * su manifiesto (C1.3). Solo importa tipos e iconos; las tareas se cargan
 * con `import()` (C1.10).
 */
export const aporteDireccion: AporteDeModulo = {
  modulo: "tablero",
  soluciones: ["tablero-operativo", "tablero-por-sucursal", "reportes-programados"],
  navegacion: [
    {
      ruta: "/tablero/operativo",
      etiqueta: "Tablero operativo",
      icono: ListTodo,
      permiso: "tablero.operativo.ver",
      solucion: "tablero-operativo",
    },
    {
      ruta: "/tablero/sucursales",
      etiqueta: "Tablero por sucursal",
      icono: Building2,
      permiso: "tablero.sucursales.ver",
      solucion: "tablero-por-sucursal",
    },
    {
      ruta: "/tablero/programados",
      etiqueta: "Reportes programados",
      icono: MailCheck,
      permiso: "tablero.programados.ver",
      solucion: "reportes-programados",
    },
  ],
  recursos: [
    { id: "operativo", etiqueta: "Tablero operativo", acciones: ["ver"] },
    { id: "sucursales", etiqueta: "Tablero por sucursal", acciones: ["ver", "editar"] },
    {
      id: "programados",
      etiqueta: "Reportes programados",
      acciones: ["ver", "crear", "editar", "ejecutar"],
    },
  ],
  tareas: async () =>
    (await import("./programados/tareas")).tareasDeReportesProgramados(),
};
