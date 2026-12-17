import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujo del Recorrido de demo de las rutas de recolección (sub-plan 11c del
 * catálogo 88): una pantalla, la de recolección. `datos.ts` lo lista en los
 * paquetes que traen Campo y logística. Diseño propio, por validar con Allan.
 */
export const FLUJOS_RECOLECCION = {
  recoleccion: {
    id: "recoleccion",
    titulo: "Residuos, de la recolección a la planta",
    gancho:
      "El cliente generador sabe cuántas toneladas se le recogieron, cuánto CO2 representan y dónde va su residuo.",
    pasos: [
      {
        id: "recoleccion",
        ruta: "/logistica/recoleccion",
        solucion: "rutas-de-recoleccion",
        usuarioId: "usr-009",
        queHacer:
          "Elige el cliente generador, abre el servicio asignado a la ruta del día, inicia la recolección, registra los kilos y avánzalo hasta la planta tratadora; luego cambia de mes y abre la vista imprimible.",
        frase:
          "Cada servicio de recolección viaja en la misma ruta que el reparto y deja su trazabilidad hasta la planta, con las toneladas y el CO2 del mes listos para el reporte del cliente.",
        porValidar: true,
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
