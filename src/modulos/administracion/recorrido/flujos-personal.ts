import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujo del Recorrido de demo de personal y capacitación (sub-plan 16b del
 * catálogo 88): el Director general ve cuánta gente tiene y cuánto le cuesta
 * con cargas sociales, y qué departamento cumple menos su capacitación; el
 * jefe de mantenimiento ve las certificaciones por vencer de su gente sin ver
 * sueldos. `datos.ts` lo lista en Servicios industriales y Completo. Todo es
 * diseño propio, por validar con Allan.
 */
export const FLUJOS_PERSONAL = {
  personal: {
    id: "personal",
    titulo: "Quién es la gente y si está capacitada",
    gancho:
      "La plantilla por sucursal con lo que cuesta de verdad, y qué cursos obligatorios y certificaciones le faltan a cada quien antes de que venzan.",
    pasos: [
      {
        id: "plantilla",
        ruta: "/personal/plantilla",
        solucion: "personal-y-capacitacion",
        usuarioId: "usr-001",
        queHacer:
          "Lee el costo mensual con cargas sociales, filtra por un departamento y abre a un empleado para ver sus cursos obligatorios.",
        frase:
          "Sabe cuánta gente tiene en cada sucursal y lo que le cuesta con cargas sociales, no solo el sueldo.",
        porValidar: true,
      },
      {
        id: "cumplimiento",
        ruta: "/personal/capacitacion",
        solucion: "personal-y-capacitacion",
        usuarioId: "usr-001",
        queHacer:
          "En «Cumplimiento», lee la tabla por departamento: el que menos cumple sale primero y en rojo bajo el umbral; expórtala a CSV.",
        frase:
          "Ve qué departamento no está tomando sus cursos y por qué, sin juntar listas de asistencia.",
        porValidar: true,
      },
      {
        id: "certificaciones",
        ruta: "/personal/capacitacion",
        solucion: "personal-y-capacitacion",
        usuarioId: "usr-015",
        queHacer:
          "En «Cursos y certificaciones», revisa las certificaciones por vencer y vencidas de su sucursal; no tiene acceso a la plantilla ni a los sueldos.",
        frase:
          "El jefe de mantenimiento sabe a quién se le vence la certificación antes de mandarlo a una altura.",
        porValidar: true,
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
