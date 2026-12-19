import { ArrowLeftRight } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Sincronización con ERP externo (sub-plan 20c del catálogo 88, C9.3): la
 * pantalla y su tarea diaria, sumadas al módulo de administración sin editar su
 * manifiesto (C1.3). La tarea se carga con `import()` (C1.10): este archivo
 * solo importa tipos e iconos.
 */
export const aporteIntegraciones: AporteDeModulo = {
  modulo: "administracion",
  soluciones: ["sincronizacion-erp-externo"],
  navegacion: [
    {
      ruta: "/administracion/integraciones",
      etiqueta: "Sincronización con ERP externo",
      icono: ArrowLeftRight,
      permiso: "administracion.integraciones.ver",
      solucion: "sincronizacion-erp-externo",
    },
  ],
  recursos: [
    {
      id: "integraciones",
      etiqueta: "Sincronización con ERP externo",
      acciones: ["ver", "sincronizar", "configurar"],
    },
  ],
  tareas: async () => (await import("./integraciones/tareas")).tareasDeIntegraciones(),
};
