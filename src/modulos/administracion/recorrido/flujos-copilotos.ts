import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujo del Recorrido de demo de los copilotos (sub-plan 18 del catálogo 88):
 * el Director general pide sus focos rojos, Compras pregunta qué comprar, el
 * vendedor qué hacer hoy y el gerente cómo va su equipo. `datos.ts` lo lista
 * en Constructora, Distribuidora, Servicios industriales y Completo; los pasos
 * con `requiereTambien` se ocultan donde su fuente no está prendida. Todo es
 * diseño propio, por validar con Allan.
 */
export const FLUJOS_COPILOTOS = {
  copilotos: {
    id: "copilotos",
    titulo: "Preguntarle al sistema",
    gancho:
      "Pregúntale al sistema qué atender, qué comprar y qué hacer hoy, y te contesta con los datos de la demo y de dónde salen.",
    pasos: [
      {
        id: "focos-rojos",
        ruta: "/copiloto/operacion",
        solucion: "copiloto-operacion",
        usuarioId: "usr-001",
        queHacer:
          "Pulsa «¿Qué focos rojos tengo ahora y qué hago primero?» y abre uno desde «Sale de».",
        frase:
          "En vez de revisar pantalla por pantalla, pregunta qué está en rojo y llega directo a resolverlo.",
      },
      {
        id: "que-comprar",
        ruta: "/copiloto/abasto",
        solucion: "copiloto-abasto",
        usuarioId: "usr-006",
        queHacer:
          "Pulsa «¿Qué compro esta semana?» y lee cuántas piezas sugiere de cada producto.",
        frase:
          "Compras sabe qué pedir y cuánto, con lo que hay y lo que ya viene en camino descontado.",
        requiereTambien: ["inventario-visual"],
      },
      {
        id: "que-hago-hoy",
        ruta: "/copiloto/comercial",
        solucion: "copiloto-comercial",
        usuarioId: "usr-010",
        queHacer:
          "Pulsa «¿Qué hago hoy?» y lee el porqué de cada actividad; luego escribe el nombre de uno de sus clientes.",
        frase:
          "El vendedor empieza el día sabiendo a quién atender primero y por qué, sin armar su lista.",
        requiereTambien: ["agenda-priorizada"],
      },
      {
        id: "mi-equipo",
        ruta: "/copiloto/comercial",
        solucion: "copiloto-comercial",
        usuarioId: "usr-009",
        queHacer:
          "Cambia el perfil a «Supervisor» y pulsa «¿Cómo va mi equipo contra la meta?».",
        frase:
          "El gerente ve quién va abajo de su meta y a quién ayudar hoy, sin pedir un reporte.",
        requiereTambien: ["ventas-y-crm"],
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
