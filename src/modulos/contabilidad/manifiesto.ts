import {
  Activity,
  BookOpen,
  Calculator,
  FileSpreadsheet,
  ListTree,
  ShieldCheck,
} from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

export const manifiestoContabilidad: ManifiestoModulo = {
  id: "contabilidad",
  nombre: "Contabilidad",
  descripcion: "Catálogo de cuentas, pólizas, estados financieros y cumplimiento fiscal.",
  icono: Calculator,
  area: "Finanzas y SAT",
  esencial: false,
  requiere: ["finanzas"],
  soluciones: ["contabilidad"],
  alertas: async () => (await import("./alertas")).alertasDeContabilidad(),
  navegacion: [
    {
      ruta: "/contabilidad/cuentas",
      etiqueta: "Catálogo de cuentas",
      icono: ListTree,
      permiso: "contabilidad.cuentas.ver",
      solucion: "contabilidad",
    },
    {
      ruta: "/contabilidad/polizas",
      etiqueta: "Pólizas",
      icono: BookOpen,
      permiso: "contabilidad.polizas.ver",
      solucion: "contabilidad",
    },
    {
      ruta: "/contabilidad/estados-financieros",
      etiqueta: "Estados financieros",
      icono: FileSpreadsheet,
      permiso: "contabilidad.estados-financieros.ver",
      solucion: "contabilidad",
    },
    {
      ruta: "/contabilidad/indicadores",
      etiqueta: "Indicadores",
      icono: Activity,
      permiso: "contabilidad.indicadores.ver",
      solucion: "contabilidad",
    },
    {
      ruta: "/contabilidad/cumplimiento",
      etiqueta: "Cumplimiento fiscal",
      icono: ShieldCheck,
      permiso: "contabilidad.cumplimiento.ver",
      solucion: "contabilidad",
    },
  ],
  recursos: [
    {
      id: "cuentas",
      etiqueta: "Catálogo de cuentas",
      acciones: ["ver", "crear", "editar"],
    },
    {
      id: "polizas",
      etiqueta: "Pólizas",
      acciones: ["ver", "crear", "editar", "aplicar", "cancelar"],
    },
    { id: "estados-financieros", etiqueta: "Estados financieros", acciones: ["ver"] },
    { id: "indicadores", etiqueta: "Indicadores", acciones: ["ver"] },
    { id: "cumplimiento", etiqueta: "Cumplimiento fiscal", acciones: ["ver", "editar"] },
  ],
};
