import { Award, CalendarClock, FileImage, PackageCheck, Radar } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Abasto en compras (sub-plan 10b del catálogo 88): pedidos y backorder,
 * recepción de mercancía, recepción con documentos, planeación MRP y
 * scorecard de proveedores, sumados al módulo `compras` sin editar su
 * manifiesto (C7 y C1.3). Solo importa tipos de forma estática; las alertas y
 * la tarea se cargan con `import()` para no cerrar el ciclo registro, aporte,
 * servicios y registro (C1.10).
 */
export const aporteComprasAbasto: AporteDeModulo = {
  modulo: "compras",
  soluciones: [
    "pedidos-y-backorder",
    "recepcion-de-mercancia",
    "recepcion-con-documentos",
    "planeacion-mrp",
    "scorecard-de-proveedores",
  ],
  navegacion: [
    {
      ruta: "/compras/pedidos",
      etiqueta: "Pedidos y backorder",
      icono: Radar,
      permiso: "compras.pedidos.ver",
      solucion: "pedidos-y-backorder",
    },
    {
      ruta: "/compras/recepciones",
      etiqueta: "Recepción de mercancía",
      icono: PackageCheck,
      permiso: "compras.recepciones.ver",
      solucion: "recepcion-de-mercancia",
    },
    {
      ruta: "/compras/llegadas",
      etiqueta: "Recepción con documentos",
      icono: FileImage,
      permiso: "compras.llegadas.ver",
      solucion: "recepcion-con-documentos",
    },
    {
      ruta: "/compras/planeacion",
      etiqueta: "Planeación MRP",
      icono: CalendarClock,
      permiso: "compras.planeacion.ver",
      solucion: "planeacion-mrp",
    },
    {
      ruta: "/compras/scorecard",
      etiqueta: "Scorecard de proveedores",
      icono: Award,
      permiso: "compras.scorecard.ver",
      solucion: "scorecard-de-proveedores",
    },
  ],
  recursos: [
    {
      id: "pedidos",
      etiqueta: "Pedidos y backorder",
      acciones: ["ver", "actualizar", "comprometer"],
    },
    {
      id: "recepciones",
      etiqueta: "Recepción de mercancía",
      acciones: ["ver", "capturar", "costear"],
    },
    {
      id: "llegadas",
      etiqueta: "Recepción con documentos",
      acciones: ["ver", "registrar"],
    },
    { id: "planeacion", etiqueta: "Planeación MRP", acciones: ["ver", "solicitar"] },
    { id: "scorecard", etiqueta: "Scorecard de proveedores", acciones: ["ver"] },
  ],
  alertas: async () => (await import("./alertas-abasto")).alertasDeAbasto(),
  tareas: async () => (await import("./tareas-abasto")).tareasDeAbasto(),
};
