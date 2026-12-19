import { GraduationCap, IdCard, Users } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

/*
 * Personal (sub-plan 16b del catálogo 88, C8.2): plantilla por sucursal con su
 * costo y cargas sociales, cumplimiento de capacitación y certificaciones con
 * vigencia. No requiere módulos: lee sus propios datos y los usuarios de la
 * sesión. Solo importa tipos e iconos; las alertas se cargan con `import()`
 * (C1.10).
 */
export const manifiestoPersonal: ManifiestoModulo = {
  id: "personal",
  nombre: "Personal",
  descripcion:
    "Plantilla por sucursal con su costo y cargas sociales, cumplimiento de capacitación y certificaciones con vigencia.",
  icono: Users,
  area: "RH y personal",
  esencial: false,
  requiere: [],
  soluciones: ["personal-y-capacitacion"],
  navegacion: [
    {
      ruta: "/personal/plantilla",
      etiqueta: "Plantilla",
      icono: IdCard,
      permiso: "personal.plantilla.ver",
      solucion: "personal-y-capacitacion",
    },
    {
      ruta: "/personal/capacitacion",
      etiqueta: "Capacitación",
      icono: GraduationCap,
      permiso: "personal.capacitacion.ver",
      solucion: "personal-y-capacitacion",
    },
  ],
  recursos: [
    { id: "plantilla", etiqueta: "Plantilla", acciones: ["ver", "editar"] },
    {
      id: "capacitacion",
      etiqueta: "Capacitación",
      acciones: ["ver", "programar", "registrar", "configurar"],
    },
  ],
  alertas: async () => (await import("./alertas")).alertasDePersonal(),
};
