import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujos del Recorrido de demo de servicios (sub-plan 16 del catálogo 88): el
 * Director general sigue los servicios bajo contrato de la lista al
 * expediente y mide lo que cuesta el equipo detenido; luego lee la eficiencia
 * semanal por línea. `datos.ts` lista «servicios» en Constructora, Servicios
 * industriales y Completo, y «eficiencia» en Constructora, Distribuidora,
 * Plazas y Completo. Las cuatro pantallas son diseño propio, por validar con
 * Allan.
 */
export const FLUJOS_SERVICIOS = {
  servicios: {
    id: "servicios",
    titulo: "Servicios de punta a punta",
    gancho:
      "Cada arrendamiento o servicio bajo contrato se sigue en sus seis etapas, con su abasto, su evidencia y lo que cuesta el equipo detenido.",
    pasos: [
      {
        id: "servicios-activos",
        ruta: "/proyectos/servicios",
        solucion: "servicios-activos",
        usuarioId: "usr-001",
        queHacer:
          "Lee los cuatro indicadores, filtra por línea y por zona, y abre el expediente de un servicio con focos desde su atajo.",
        frase:
          "En una sola lista se ve qué servicios van atrasados y en qué etapa está cada uno.",
        porValidar: true,
      },
      {
        id: "expediente-por-servicio",
        ruta: "/proyectos/expedientes",
        solucion: "expediente-por-servicio",
        usuarioId: "usr-001",
        queHacer:
          "Abre un servicio con focos, captura un surtido, avanza su etapa actual con una foto de evidencia e imprime la hoja del expediente.",
        frase:
          "El expediente junta el contrato, el abasto y la evidencia de cada etapa: nada se da por hecho sin su respaldo.",
        porValidar: true,
      },
      {
        id: "riesgo-economico",
        ruta: "/proyectos/riesgo",
        solucion: "riesgo-economico",
        usuarioId: "usr-001",
        queHacer:
          "Lee el riesgo diario y su equivalente a 30 días, filtra la región de un taller y abre el detalle por servicio.",
        frase:
          "Cada día que un equipo pasa en el taller deja de rentarse: aquí se ve cuánto dinero es y de qué servicio.",
        porValidar: true,
      },
    ],
  },
  eficiencia: {
    id: "eficiencia",
    titulo: "Eficiencia por semana",
    gancho:
      "La dirección ve, semana a semana y por región, qué tanto se cumplen a tiempo las etapas comprometidas.",
    pasos: [
      {
        id: "eficiencia-semanal",
        ruta: "/tablero/eficiencia",
        solucion: "eficiencia-semanal",
        usuarioId: "usr-001",
        queHacer:
          "Lee la regla bajo el título, recorre las pestañas por línea, filtra una región y exporta la matriz.",
        frase:
          "Cada celda se compara contra su meta: se ve de un vistazo qué región y qué línea se están quedando atrás.",
        porValidar: true,
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
