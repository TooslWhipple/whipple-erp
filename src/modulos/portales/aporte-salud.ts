import { CalendarClock, HeartPulse, Pill } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * App de salud para pacientes (sub-plan 20b del catálogo 88, C9.3): cada
 * paciente ve sus citas y su tratamiento en su teléfono, sumado al módulo
 * `portales` sin editar su manifiesto (C1.3). Las tres pantallas son de
 * `app-de-salud`; recursos con prefijo `salud-`. La tarea del recordatorio se
 * carga con `import()` (C1.10): este archivo solo importa tipos e iconos.
 */
export const aporteSalud: AporteDeModulo = {
  modulo: "portales",
  soluciones: ["app-de-salud"],
  navegacion: [
    {
      ruta: "/portales/salud",
      etiqueta: "Mi salud",
      icono: HeartPulse,
      permiso: "portales.salud-inicio.ver",
      solucion: "app-de-salud",
      grupo: "Paciente",
    },
    {
      ruta: "/portales/salud/citas",
      etiqueta: "Mis citas",
      icono: CalendarClock,
      permiso: "portales.salud-citas.ver",
      solucion: "app-de-salud",
      grupo: "Paciente",
    },
    {
      ruta: "/portales/salud/tratamiento",
      etiqueta: "Mi tratamiento",
      icono: Pill,
      permiso: "portales.salud-tratamiento.ver",
      solucion: "app-de-salud",
      grupo: "Paciente",
    },
  ],
  recursos: [
    {
      id: "salud-inicio",
      etiqueta: "Inicio de la app de salud",
      acciones: ["ver"],
    },
    {
      id: "salud-citas",
      etiqueta: "Citas de la app de salud",
      acciones: ["ver", "agendar"],
    },
    {
      id: "salud-tratamiento",
      etiqueta: "Tratamiento de la app de salud",
      acciones: ["ver", "registrar"],
    },
  ],
  tareas: async () => (await import("./salud/tareas")).tareasDeSalud(),
};
