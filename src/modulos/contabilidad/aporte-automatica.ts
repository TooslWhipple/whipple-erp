import { ClipboardCheck, ListChecks } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Contabilidad automática, de la factura a la póliza (sub-plan 09 del
 * catálogo 88), sumada al módulo `contabilidad` sin editar su manifiesto
 * (C7 y C1.3). Solo importa tipos y datos planos; alertas y tareas se cargan
 * con `import()` para no cerrar el ciclo registro, aporte, servicios y
 * registro (C1.10).
 */
export const aporteContabilidadAutomatica: AporteDeModulo = {
  modulo: "contabilidad",
  soluciones: ["contabilidad-automatica"],
  navegacion: [
    {
      ruta: "/contabilidad/polizas-por-confirmar",
      etiqueta: "Pólizas por confirmar",
      icono: ClipboardCheck,
      permiso: "contabilidad.por-confirmar.ver",
      solucion: "contabilidad-automatica",
    },
    {
      ruta: "/contabilidad/operaciones",
      etiqueta: "Estatus por operación",
      icono: ListChecks,
      permiso: "contabilidad.operaciones.ver",
      solucion: "contabilidad-automatica",
    },
  ],
  recursos: [
    { id: "por-confirmar", etiqueta: "Pólizas por confirmar", acciones: ["ver"] },
    {
      id: "operaciones",
      etiqueta: "Estatus por operación",
      acciones: ["ver", "ejecutar"],
    },
  ],
  alertas: async () =>
    (await import("./alertas-automatica")).alertasDeContabilidadAutomatica(),
  tareas: async () =>
    (await import("./tareas-automatica")).tareasDeContabilidadAutomatica(),
};
