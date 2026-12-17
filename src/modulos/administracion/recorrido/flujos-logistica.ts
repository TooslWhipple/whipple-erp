import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujo del Recorrido de demo del módulo de logística (sub-plan 11 del
 * catálogo 88): una pantalla por paso. `datos.ts` lo lista en los paquetes
 * que traen Campo y logística.
 */
export const FLUJOS_LOGISTICA = {
  logistica: {
    id: "logistica",
    titulo: "Del plan de rutas a la unidad en la calle",
    gancho:
      "Cada ruta sabe cuánto cuesta antes de salir, y cada retraso se ve antes de que el cliente llame.",
    pasos: [
      {
        id: "planeador",
        ruta: "/logistica/planeador",
        solucion: "planeador-de-rutas",
        usuarioId: "usr-009",
        queHacer:
          "Pulsa «Nueva ruta», marca unos pedidos, pulsa «Ordenar por cercanía» y prográmala.",
        frase:
          "La ruta se arma por cercanía y antes de salir ya dice cuántos kilómetros recorre y cuánto cuesta el traslado.",
        porValidar: true,
      },
      {
        id: "ruta-del-dia",
        ruta: "/logistica/ruta-del-dia",
        solucion: "ruta-del-dia",
        usuarioId: "usr-010",
        queHacer:
          "Revisa los traslados y la gasolina del mes, y marca una visita como hecha.",
        frase:
          "El vendedor ve su día completo: a quién visita, cuánto maneja, cuánta gasolina le queda y si pasa demasiado tiempo en el auto.",
        porValidar: true,
      },
      {
        id: "monitor",
        ruta: "/logistica/monitor",
        solucion: "logistica-con-mapa",
        usuarioId: "usr-009",
        queHacer: "Abre la unidad en riesgo y muestra la ETA corrida de sus entregas.",
        frase:
          "Una unidad que va más de diez minutos atrasada se marca sola, con la nueva hora de llegada de cada entrega.",
        porValidar: true,
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
