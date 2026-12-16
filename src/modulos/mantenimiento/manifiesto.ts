import {
  ClipboardList,
  Forklift,
  PiggyBank,
  ScanSearch,
  Warehouse,
  Wrench,
} from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

import { autorizacionesDemo } from "./datos/demo";
import { TIPO_AUTORIZACION_SOBREGIRO } from "./dominio/presupuesto";

/*
 * Mantenimiento y activos (C6): órdenes con presupuesto y sobregiro, talleres,
 * activos por serie con recall y equipos en renta. Solo importa de forma
 * estática los datos planos de `demo.ts`; alertas y tareas se cargan con
 * `import()` para no cerrar un ciclo con el registro de autorizaciones (C1.10).
 * Requiere solo catálogos: la liga a proyectos y el Buzón SAT son opcionales.
 */
export const manifiestoMantenimiento: ManifiestoModulo = {
  id: "mantenimiento",
  nombre: "Mantenimiento",
  descripcion:
    "Órdenes preventivas y correctivas con evidencia y presupuesto anual, talleres, activos por número de serie con recall y equipos en renta.",
  icono: Wrench,
  area: "Mantenimiento y activos",
  esencial: false,
  requiere: ["catalogos"],
  soluciones: [
    "mantenimiento-de-equipo",
    "talleres",
    "busqueda-por-serie",
    "equipos-en-renta",
  ],
  navegacion: [
    {
      ruta: "/mantenimiento/ordenes",
      etiqueta: "Órdenes",
      icono: ClipboardList,
      permiso: "mantenimiento.ordenes.ver",
      solucion: "mantenimiento-de-equipo",
    },
    {
      ruta: "/mantenimiento/presupuestos",
      etiqueta: "Presupuestos",
      icono: PiggyBank,
      permiso: "mantenimiento.presupuestos.ver",
      solucion: "mantenimiento-de-equipo",
    },
    {
      ruta: "/mantenimiento/talleres",
      etiqueta: "Talleres",
      icono: Warehouse,
      permiso: "mantenimiento.talleres.ver",
      solucion: "talleres",
    },
    {
      ruta: "/mantenimiento/activos",
      etiqueta: "Activos por serie",
      icono: ScanSearch,
      permiso: "mantenimiento.activos.ver",
      solucion: "busqueda-por-serie",
    },
    {
      ruta: "/mantenimiento/equipos-en-renta",
      etiqueta: "Equipos en renta",
      icono: Forklift,
      permiso: "mantenimiento.renta.ver",
      solucion: "equipos-en-renta",
    },
  ],
  recursos: [
    {
      id: "ordenes",
      etiqueta: "Órdenes de mantenimiento",
      acciones: ["ver", "crear", "editar", "avanzar"],
    },
    { id: "presupuestos", etiqueta: "Presupuestos", acciones: ["ver", "editar"] },
    { id: "sobregiros", etiqueta: "Sobregiros", acciones: ["ver", "autorizar"] },
    { id: "talleres", etiqueta: "Talleres", acciones: ["ver", "operar"] },
    {
      id: "activos",
      etiqueta: "Activos por serie",
      acciones: ["ver", "crear", "editar", "avisar"],
    },
    { id: "renta", etiqueta: "Equipos en renta", acciones: ["ver"] },
  ],
  alertas: async () => (await import("./alertas")).alertasDeMantenimiento(),
  tareas: async () => (await import("./tareas")).tareasDeMantenimiento(),
  autorizacionesDemo,
  tiposAutorizacion: {
    [TIPO_AUTORIZACION_SOBREGIRO]: "Sobregiro de mantenimiento",
  },
};
