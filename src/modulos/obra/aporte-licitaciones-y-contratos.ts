import { FileSignature, ScanSearch } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Licitaciones y contratos (sub-plan 13b del catálogo 88): el lado venta de
 * las licitaciones y los contratos marco con clientes, sumados al módulo
 * `obra` sin editar su manifiesto (C1.3) y sin cruzarse con las licitaciones
 * de compra a contratistas. Solo importa iconos y tipos; alertas y tareas se
 * cargan con `import()` (C1.10).
 */
export const aporteLicitacionesYContratos: AporteDeModulo = {
  modulo: "obra",
  soluciones: ["licitaciones-y-contratos"],
  navegacion: [
    {
      ruta: "/obra/licitaciones-de-venta",
      etiqueta: "Licitaciones de venta",
      icono: ScanSearch,
      permiso: "obra.licitaciones-de-venta.ver",
      solucion: "licitaciones-y-contratos",
    },
    {
      ruta: "/obra/contratos-marco",
      etiqueta: "Contratos marco",
      icono: FileSignature,
      permiso: "obra.contratos-marco.ver",
      solucion: "licitaciones-y-contratos",
    },
  ],
  recursos: [
    {
      id: "licitaciones-de-venta",
      etiqueta: "Licitaciones de venta",
      acciones: ["ver", "decidir", "escanear"],
    },
    {
      id: "contratos-marco",
      etiqueta: "Contratos marco",
      acciones: ["ver", "crear", "editar", "ligar"],
    },
  ],
  alertas: async () => (await import("./alertas-venta")).alertasDeVenta(),
  tareas: async () => (await import("./tareas-venta")).tareasDeVenta(),
};
